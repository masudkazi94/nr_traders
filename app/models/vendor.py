from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base

class Vendor(Base):
    __tablename__ = "vendors"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    contact_phone = Column(String, nullable=False)
    commission_rate = Column(Integer, default=10)  # e.g., 10%
    created_at = Column(DateTime, server_default=func.now())

    products = relationship("Product", back_populates="vendor")