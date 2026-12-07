from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.product import Product
from app.models.vendor import Vendor
from app.schemas.product import ProductCreate, ProductResponse
from app.api.v1.routes.auth import require_owner
from app.models.user import User

router = APIRouter(prefix="/products", tags=["products"])


def _check_vendor(db: Session, vendor_id: int | None):
    if not vendor_id:
        raise HTTPException(400, "Please select a vendor for this product")
    if not db.get(Vendor, vendor_id):
        raise HTTPException(400, "Selected vendor does not exist")


# Public: every active product from every vendor, in one common list
@router.get("", response_model=list[ProductResponse])
def list_products(db: Session = Depends(get_db)):
    return db.query(Product).filter(Product.is_active == 1).order_by(Product.id.desc()).all()


@router.get("/{product_id}", response_model=ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(
        Product.id == product_id, Product.is_active == 1
    ).first()
    if not product:
        raise HTTPException(404, "Product not found")
    return product


@router.post("", response_model=ProductResponse, status_code=201)
def add_product(
    data: ProductCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    _check_vendor(db, data.vendor_id)
    product = Product(**data.model_dump())
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


@router.put("/{product_id}/toggle")
def toggle_product(
    product_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(404, "Product not found")
    product.is_active = 0 if product.is_active == 1 else 1
    db.commit()
    return {"ok": True, "is_active": product.is_active}


@router.put("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    data: ProductCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(404, "Product not found")
    _check_vendor(db, data.vendor_id)
    for key, value in data.model_dump().items():
        setattr(product, key, value)
    db.commit()
    db.refresh(product)
    return product


@router.delete("/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(404, "Product not found")
    
    # Permanently delete the product from the database
    db.delete(product)
    db.commit()
    return {"ok": True, "message": "Product permanently deleted"}