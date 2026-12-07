from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from app.core.database import get_db
from app.models.franchise import FranchiseLead
from app.models.user import User
from app.api.v1.routes.auth import require_owner

router = APIRouter(prefix="/franchise", tags=["franchise"])


class FranchiseIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str = Field(pattern=r"^[0-9]{10}$")
    shop_name: str | None = Field(default=None, max_length=150)
    city: str | None = Field(default=None, max_length=100)
    message: str | None = Field(default=None, max_length=1000)


@router.post("")
def apply_franchise(data: FranchiseIn, db: Session = Depends(get_db)):
    db.add(FranchiseLead(**data.model_dump()))
    db.commit()
    return {"ok": True, "message": "Application received. We will contact you soon."}


@router.get("")
def list_leads(db: Session = Depends(get_db), user: User = Depends(require_owner)):
    rows = db.query(FranchiseLead).order_by(FranchiseLead.id.desc()).all()
    return [{
        "id": r.id, "name": r.name, "phone": r.phone, "shop_name": r.shop_name,
        "city": r.city, "message": r.message, "status": r.status,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    } for r in rows]


@router.put("/{lead_id}/contacted")
def mark_contacted(lead_id: int, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    lead = db.get(FranchiseLead, lead_id)
    if not lead:
        raise HTTPException(404, "Lead not found")
    lead.status = "contacted" if lead.status == "new" else "new"
    db.commit()
    return {"ok": True, "status": lead.status}