from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from app.core.database import get_db
from app.core.security import hash_password
from app.models.user import User
from app.models.vendor import Vendor
from app.models.product import Product
from app.models.order import Order, OrderItem
from app.models.franchise import FranchiseLead
from app.schemas.product import ProductResponse
from app.api.v1.routes.auth import require_owner
from app.api.v1.routes.orders import _order_to_dict

router = APIRouter(prefix="/admin", tags=["admin"])


class VendorCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    contact_phone: str = Field(pattern=r"^[0-9]{10}$")
    password: str = Field(min_length=6)
    commission_rate: int = Field(default=10, ge=0, le=100)


class VendorUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    contact_phone: str = Field(pattern=r"^[0-9]{10}$")
    commission_rate: int = Field(default=10, ge=0, le=100)
    password: str | None = None   # leave empty to keep the old password


@router.get("/products", response_model=list[ProductResponse])
def all_products(db: Session = Depends(get_db), user: User = Depends(require_owner)):
    return db.query(Product).order_by(Product.id.desc()).all()


@router.get("/vendors")
def list_vendors(db: Session = Depends(get_db), user: User = Depends(require_owner)):
    sales = dict(
        db.query(Product.vendor_id, func.sum(OrderItem.price * OrderItem.quantity))
        .join(OrderItem, OrderItem.product_id == Product.id)
        .join(Order, Order.id == OrderItem.order_id)
        .filter(Order.status != "cancelled")
        .group_by(Product.vendor_id).all()
    )
    counts = dict(db.query(Product.vendor_id, func.count(Product.id)).group_by(Product.vendor_id).all())
    return [{
        "id": v.id, "name": v.name, "contact_phone": v.contact_phone,
        "commission_rate": v.commission_rate,
        "product_count": counts.get(v.id, 0),
        "sales_total": float(sales.get(v.id) or 0),
    } for v in db.query(Vendor).order_by(Vendor.id).all()]


@router.post("/vendors")
def create_vendor(data: VendorCreate, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    if db.query(User).filter(User.phone == data.contact_phone).first():
        raise HTTPException(400, "This phone number already has an account")
    vendor = Vendor(name=data.name, contact_phone=data.contact_phone, commission_rate=data.commission_rate)
    db.add(vendor)
    db.flush()
    db.add(User(
        phone=data.contact_phone, name=data.name,
        hashed_password=hash_password(data.password),
        role="vendor", vendor_id=vendor.id,
    ))
    db.commit()
    return {"ok": True, "message": "Vendor created", "id": vendor.id}


@router.put("/vendors/{vendor_id}")
def update_vendor(vendor_id: int, data: VendorUpdate, db: Session = Depends(get_db),
                  user: User = Depends(require_owner)):
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(404, "Vendor not found")
    vuser = db.query(User).filter(User.vendor_id == vendor_id).first()
    clash = db.query(User).filter(User.phone == data.contact_phone).first()
    if clash and (not vuser or clash.id != vuser.id):
        raise HTTPException(400, "This phone number already has an account")
    if data.password and len(data.password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    vendor.name, vendor.contact_phone, vendor.commission_rate = data.name, data.contact_phone, data.commission_rate
    if vuser:
        vuser.name, vuser.phone = data.name, data.contact_phone
        if data.password:
            vuser.hashed_password = hash_password(data.password)
    db.commit()
    return {"ok": True, "message": "Vendor updated"}


@router.get("/stats")
def dashboard_stats(db: Session = Depends(get_db), user: User = Depends(require_owner)):
    start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    live = Order.status != "cancelled"
    return {
        "total_orders": db.query(func.count(Order.id)).scalar() or 0,
        "revenue_total": float(db.query(func.coalesce(func.sum(Order.total_amount), 0)).filter(live).scalar() or 0),
        "today_orders": db.query(func.count(Order.id)).filter(Order.created_at >= start).scalar() or 0,
        "pending_orders": db.query(func.count(Order.id)).filter(Order.status == "pending").scalar() or 0,
        "vendors": db.query(func.count(Vendor.id)).scalar() or 0,
        "products": db.query(func.count(Product.id)).scalar() or 0,
        "new_leads": db.query(func.count(FranchiseLead.id)).filter(FranchiseLead.status == "new").scalar() or 0,
    }

@router.get("/all")
def get_all_orders(db: Session = Depends(get_db), user: User = Depends(require_owner)):
    orders = db.query(Order).order_by(Order.id.desc()).all()
    return [_order_to_dict(o) for o in orders]

@router.delete("/vendors/{vendor_id}")
def delete_vendor(vendor_id: int, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(404, "Vendor not found")
    
    # 1. Check if they have active products
    product_count = db.query(Product).filter(Product.vendor_id == vendor_id).count()
    if product_count > 0:
        raise HTTPException(400, f"Cannot delete vendor. They still have {product_count} products. Please delete their products first.")
    
    # 2. Delete the vendor's login account
    vuser = db.query(User).filter(User.vendor_id == vendor_id).first()
    if vuser:
        db.delete(vuser)
        
    # 3. Delete the vendor profile
    db.delete(vendor)
    db.commit()
    
    return {"ok": True, "message": "Vendor deleted successfully"}