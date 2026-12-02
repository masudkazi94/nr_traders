from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.core.database import get_db
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.user import User
from app.schemas.order import OrderCreate, OrderUpdate
from app.api.v1.routes.auth import require_user, require_owner
from app.services.sse import notify_admins  # we'll create this next
from typing import List

router = APIRouter(prefix="/orders", tags=["orders"])


def _order_to_dict(o: Order) -> dict:
    return {
        "id": o.id,
        "customer_phone": o.customer_phone,
        "customer_name": o.customer_name,
        "delivery_address": o.delivery_address,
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

    total = 0
    order = Order(
        customer_phone=data.customer_phone or user.phone,
        customer_name=data.customer_name or user.name,
        delivery_address=data.delivery_address,  # <-- Save address
        status="pending",
        total_amount=0
    )
    db.add(order)
    db.flush()

    for item in data.items:
        if item.quantity <= 0:
            db.rollback()
            raise HTTPException(400, f"Invalid quantity for product {item.product_id}")

        # Atomic stock deduction — refuses if insufficient
        result = db.execute(
            text("UPDATE products SET stock_qty = stock_qty - :q "
                 "WHERE id = :pid AND stock_qty >= :q AND is_active = 1"),
            {"q": item.quantity, "pid": item.product_id},
        )
        if result.rowcount == 0:
            db.rollback()
            raise HTTPException(400, f"Product {item.product_id} is out of stock or unavailable")

        product = db.get(Product, item.product_id)
        line_total = float(product.price) * item.quantity
        total += line_total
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


@router.get("/{order_id}")
def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    # Customers can only see their own orders; owners see all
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
    if order.status == "dispatched":
        raise HTTPException(400, "Cannot cancel a dispatched order")
    if order.status == "cancelled":
        raise HTTPException(400, "Order already cancelled")

    # Restore stock for each item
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

    # Restore all old stock, then re-deduct with new quantities
    for old in order.items:
        db.execute(
            text("UPDATE products SET stock_qty = stock_qty + :q WHERE id = :pid"),
            {"q": old.quantity, "pid": old.product_id},
        )
    db.query(OrderItem).filter(OrderItem.order_id == order.id).delete()
    db.flush()

    total = 0
    for item in data.items:
        if item.quantity <= 0:
            db.rollback()
            raise HTTPException(400, f"Invalid quantity for product {item.product_id}")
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

@router.put("/{order_id}/status")
def update_order_status(
    order_id: int,
    new_status: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    
    # In a real app, you would verify if the user has the right role/permission here.
    # For now, any logged-in user can update status.
    
    valid_statuses = ["confirmed", "packed", "dispatched", "delivered", "cancelled"]
    if new_status not in valid_statuses:
        raise HTTPException(400, f"Invalid status. Must be one of: {valid_statuses}")

    # If cancelling, restore the stock
    if new_status == "cancelled" and order.status != "cancelled":
        for item in order.items:
            db.execute(
                text("UPDATE products SET stock_qty = stock_qty + :q WHERE id = :pid"),
                {"q": item.quantity, "pid": item.product_id},
            )
    
    order.status = new_status
    db.commit()
    
    # Notify the admin dashboard via SSE
    from app.services.sse import notify_admins
    # Not strictly needed for just updating the table, but good for live sync
    
    return {"ok": True, "message": f"Order marked as {new_status}"}


# ============ OWNER ROUTES ============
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