from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User
from app.models.vendor import Vendor
from app.models.product import Product
from app.models.order import Order, OrderItem
from app.schemas.product import ProductCreate, ProductResponse
from app.api.v1.routes.auth import require_vendor

router = APIRouter(prefix="/vendor", tags=["vendor"])


def _my_product(db: Session, user: User, product_id: int) -> Product:
    p = db.query(Product).filter(Product.id == product_id, Product.vendor_id == user.vendor_id).first()
    if not p:
        raise HTTPException(404, "Product not found")
    return p


def _my_orders(db: Session, vendor_id: int) -> list[dict]:
    """Orders containing this vendor's items; only the vendor's own lines are included."""
    rows = (
        db.query(OrderItem, Order)
        .join(Order, Order.id == OrderItem.order_id)
        .join(Product, Product.id == OrderItem.product_id)
        .filter(Product.vendor_id == vendor_id)
        .order_by(Order.id.desc())
        .all()
    )
    out: dict[int, dict] = {}
    for item, o in rows:
        d = out.setdefault(o.id, {
            "id": o.id, "status": o.status,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "customer_name": o.customer_name, "customer_phone": o.customer_phone,
            "delivery_address": o.delivery_address,
            "payment_method": o.payment_method or "COD",
            "items": [], "vendor_total": 0.0,
        })
        line = float(item.price) * float(item.quantity)
        d["items"].append({"product_name": item.product_name, "quantity": float(item.quantity),
                           "price": float(item.price), "line_total": line})
        d["vendor_total"] += line
    return list(out.values())


@router.get("/me")
def vendor_me(db: Session = Depends(get_db), user: User = Depends(require_vendor)):
    v = db.get(Vendor, user.vendor_id)
    return {"id": v.id, "name": v.name, "contact_phone": v.contact_phone, "commission_rate": v.commission_rate}


@router.get("/stats")
def vendor_stats(db: Session = Depends(get_db), user: User = Depends(require_vendor)):
    v = db.get(Vendor, user.vendor_id)
    orders = _my_orders(db, user.vendor_id)
    live = [o for o in orders if o["status"] != "cancelled"]
    gross = sum(o["vendor_total"] for o in live)
    rate = v.commission_rate or 0
    prods = db.query(Product).filter(Product.vendor_id == user.vendor_id).all()
    return {
        "orders_count": len(live),
        "pending_orders": len([o for o in orders if o["status"] in ("pending", "confirmed", "packed")]),
        "items_sold": sum(len(o["items"]) for o in live),
        "gross_sales": gross,
        "commission_rate": rate,
        "commission": round(gross * rate / 100, 2),
        "net_earnings": round(gross * (100 - rate) / 100, 2),
        "products": len(prods),
        "low_stock": [{"id": p.id, "name": p.name, "stock_qty": float(p.stock_qty or 0), "unit": p.unit}
                      for p in prods if p.is_active == 1 and float(p.stock_qty or 0) <= 5],
    }


@router.get("/orders")
def vendor_orders(db: Session = Depends(get_db), user: User = Depends(require_vendor)):
    return _my_orders(db, user.vendor_id)


@router.get("/products", response_model=list[ProductResponse])
def my_products(db: Session = Depends(get_db), user: User = Depends(require_vendor)):
    return db.query(Product).filter(Product.vendor_id == user.vendor_id).order_by(Product.id.desc()).all()


@router.post("/products", response_model=ProductResponse, status_code=201)
def add_my_product(data: ProductCreate, db: Session = Depends(get_db), user: User = Depends(require_vendor)):
    body = data.model_dump()
    body["vendor_id"] = user.vendor_id
    p = Product(**body)
    db.add(p); db.commit(); db.refresh(p)
    return p


@router.put("/products/{product_id}/toggle")
def toggle_my_product(product_id: int, db: Session = Depends(get_db), user: User = Depends(require_vendor)):
    p = _my_product(db, user, product_id)
    p.is_active = 0 if p.is_active == 1 else 1
    db.commit()
    return {"ok": True, "is_active": p.is_active}


@router.put("/products/{product_id}", response_model=ProductResponse)
def update_my_product(product_id: int, data: ProductCreate, db: Session = Depends(get_db),
                      user: User = Depends(require_vendor)):
    p = _my_product(db, user, product_id)
    for k, v in data.model_dump().items():
        if k != "vendor_id":
            setattr(p, k, v)
    db.commit(); db.refresh(p)
    return p

@router.delete("/products/{product_id}")
def delete_my_product(product_id: int, db: Session = Depends(get_db), user: User = Depends(require_vendor)):
    p = _my_product(db, user, product_id)
    db.delete(p)
    db.commit()
    return {"ok": True, "message": "Product deleted"}