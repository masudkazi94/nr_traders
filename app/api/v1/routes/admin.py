from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.core.database import get_db
from app.models.user import User
from app.api.v1.routes.auth import require_owner
from datetime import datetime, timedelta
from app.models.product import Product
from app.schemas.product import ProductResponse
from app.models.order import Order
from app.api.v1.routes.orders import _order_to_dict

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/products", response_model=list[ProductResponse])
def all_products(
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    return db.query(Product).order_by(Product.id).all()
    
@router.get("/stats")
def dashboard_stats(
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    today = datetime.utcnow().date().isoformat()

    total_orders = db.execute(text("SELECT COUNT(*) FROM orders")).scalar() or 0
    pending_orders = db.execute(
        text("SELECT COUNT(*) FROM orders WHERE status = 'pending'")
    ).scalar() or 0
    dispatched_today = db.execute(
        text("SELECT COUNT(*) FROM orders WHERE status = 'dispatched' "
             "AND DATE(created_at) = :today"),
        {"today": today},
    ).scalar() or 0
    revenue_today = db.execute(
        text("SELECT COALESCE(SUM(total_amount), 0) FROM orders "
             "WHERE status != 'cancelled' AND DATE(created_at) = :today"),
        {"today": today},
    ).scalar() or 0
    revenue_total = db.execute(
        text("SELECT COALESCE(SUM(total_amount), 0) FROM orders "
             "WHERE status != 'cancelled'"),
    ).scalar() or 0

    return {
        "total_orders": total_orders,
        "pending_orders": pending_orders,
        "dispatched_today": dispatched_today,
        "revenue_today": float(revenue_today),
        "revenue_total": float(revenue_total),
    }
@router.get("/all")
def get_all_orders(
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    orders = db.query(Order).order_by(Order.id.desc()).all()
    return [_order_to_dict(o) for o in orders]