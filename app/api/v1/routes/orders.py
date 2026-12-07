from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.core.database import get_db
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.user import User
from app.schemas.order import OrderCreate, OrderUpdate
from app.api.v1.routes.auth import require_user, require_owner
from app.services.sse import notify_admins

router = APIRouter(prefix="/orders", tags=["orders"])

PAYMENT_METHODS = ("COD", "UPI")
VALID_STATUSES = ["pending", "confirmed", "packed", "dispatched", "delivered", "cancelled"]


def _order_to_dict(o: Order) -> dict:
    return {
        "id": o.id,
        "customer_phone": o.customer_phone,
        "customer_name": o.customer_name,
        "delivery_address": o.delivery_address,
        "payment_method": o.payment_method or "COD",
        "order_note": o.order_note,
        "status": o.status,
        "total_amount": float(o.total_amount),
        "created_at": o.created_at.isoformat() if o.created_at else None,
        "items": [
            {
                "product_id": i.product_id,
                "product_name": i.product_name,
                "quantity": float(i.quantity),
                "price": float(i.price),
                "line_total": float(i.price) * float(i.quantity),
            }
            for i in o.items
        ],
    }


# ============ CUSTOMER ROUTES ============
@router.post("", status_code=201)
def place_order(
    data: OrderCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    if not data.items:
        raise HTTPException(400, "Empty order")
    if not (data.delivery_address or "").strip():
        raise HTTPException(400, "Delivery address is required")
    pay = (data.payment_method or "COD").upper()
    if pay not in PAYMENT_METHODS:
        raise HTTPException(400, "Invalid payment method")

    total = 0
    order = Order(
        customer_phone=data.customer_phone or user.phone,
        customer_name=data.customer_name or user.name,
        delivery_address=data.delivery_address.strip(),
        payment_method=pay,
        order_note=data.order_note,
        status="pending",
        total_amount=0,
    )
    db.add(order)
    db.flush()

    for item in data.items:
        if item.quantity <= 0:
            db.rollback()
            raise HTTPException(400, f"Invalid quantity for product {item.product_id}")

        # Atomic stock deduction: refuses if insufficient
        result = db.execute(
            text("UPDATE products SET stock_qty = stock_qty - :q "
                 "WHERE id = :pid AND stock_qty >= :q AND is_active = 1"),
            {"q": item.quantity, "pid": item.product_id},
        )
        if result.rowcount == 0:
            db.rollback()
            raise HTTPException(400, f"Product {item.product_id} is out of stock or unavailable")

        product = db.get(Product, item.product_id)
        total += float(product.price) * item.quantity
        db.add(OrderItem(
            order_id=order.id,
            product_id=product.id,
            product_name=product.name,
            quantity=item.quantity,
            price=product.price,
        ))

    order.total_amount = total
    db.commit()
    db.refresh(order)
    order = db.query(Order).filter(Order.id == order.id).first()
    result = _order_to_dict(order)
    notify_admins(result)
    return result


@router.get("/me")
def my_orders(
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    orders = (
        db.query(Order)
        .filter(Order.customer_phone == user.phone)
        .order_by(Order.id.desc())
        .all()
    )
    return [_order_to_dict(o) for o in orders]


# ============ OWNER ROUTES (declared before /{order_id} routes) ============
@router.get("/admin/all")
def all_orders(
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    orders = db.query(Order).order_by(Order.id.desc()).all()
    return [_order_to_dict(o) for o in orders]


@router.put("/admin/{order_id}/dispatch")
def dispatch_order(
    order_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    if order.status != "pending":
        raise HTTPException(400, f"Cannot dispatch order with status '{order.status}'")
    order.status = "dispatched"
    db.commit()
    return {"ok": True, "message": "Order marked as dispatched"}


@router.put("/{order_id}/status")
def update_order_status(
    order_id: int,
    new_status: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),   # owner only (was open to any logged-in user)
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    if new_status not in VALID_STATUSES:
        raise HTTPException(400, f"Invalid status. Must be one of: {VALID_STATUSES}")
    if order.status == "cancelled" and new_status != "cancelled":
        raise HTTPException(400, "Cancelled orders cannot be reopened (stock was already restored)")

    if new_status == "cancelled" and order.status != "cancelled":
        for item in order.items:
            db.execute(
                text("UPDATE products SET stock_qty = stock_qty + :q WHERE id = :pid"),
                {"q": item.quantity, "pid": item.product_id},
            )

    order.status = new_status
    db.commit()
    return {"ok": True, "message": f"Order marked as {new_status}"}


# ============ SINGLE-ORDER ROUTES ============
@router.get("/{order_id}")
def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    if user.role != "owner" and order.customer_phone != user.phone:
        raise HTTPException(403, "Not your order")
    return _order_to_dict(order)


@router.put("/{order_id}/cancel")
def cancel_order(
    order_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    if user.role != "owner" and order.customer_phone != user.phone:
        raise HTTPException(403, "Not your order")
    if order.status in ("dispatched", "delivered"):
        raise HTTPException(400, f"Cannot cancel a {order.status} order")
    if order.status == "cancelled":
        raise HTTPException(400, "Order already cancelled")

    for item in order.items:
        db.execute(
            text("UPDATE products SET stock_qty = stock_qty + :q WHERE id = :pid"),
            {"q": item.quantity, "pid": item.product_id},
        )
    order.status = "cancelled"
    db.commit()
    return {"ok": True, "message": "Order cancelled and stock restored"}


@router.put("/{order_id}")
def update_order(
    order_id: int,
    data: OrderUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    if user.role != "owner" and order.customer_phone != user.phone:
        raise HTTPException(403, "Not your order")
    if order.status != "pending":
        raise HTTPException(400, "Only pending orders can be edited")

    for old in order.items:
        db.execute(
            text("UPDATE products SET stock_qty = stock_qty + :q WHERE id = :pid"),
            {"q": old.quantity, "pid": old.product_id},
        )
    db.query(OrderItem).filter(OrderItem.order_id == order.id).delete()
    db.flush()

    total = 0
    for item in data.items:
        result = db.execute(
            text("UPDATE products SET stock_qty = stock_qty - :q "
                 "WHERE id = :pid AND stock_qty >= :q AND is_active = 1"),
            {"q": item.quantity, "pid": item.product_id},
        )
        if result.rowcount == 0:
            db.rollback()
            raise HTTPException(400, f"Product {item.product_id} not enough stock")
        product = db.get(Product, item.product_id)
        total += float(product.price) * item.quantity
        db.add(OrderItem(
            order_id=order.id,
            product_id=product.id,
            product_name=product.name,
            quantity=item.quantity,
            price=product.price,
        ))

    order.total_amount = total
    db.commit()
    db.refresh(order)
    order = db.query(Order).filter(Order.id == order.id).first()
    return _order_to_dict(order)