from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    phone = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="customer")  # customer / owner / vendor
    vendor_id = Column(Integer, ForeignKey("vendors.id"), nullable=True) # Links user to a vendor
    created_at = Column(DateTime, server_default=func.now())