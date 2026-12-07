from sqlalchemy import Column, Integer, String, Numeric, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base

class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True)
    vendor_id = Column(Integer, ForeignKey("vendors.id"), nullable=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)   # short line shown on cards
    details = Column(Text, nullable=True)       # long details shown on product page
    image_url = Column(String, nullable=True)
    price = Column(Numeric(10, 2), nullable=False)
    unit = Column(String, nullable=False)
    stock_qty = Column(Numeric(10, 2), default=0)
    is_active = Column(Integer, default=1)
    created_at = Column(DateTime, server_default=func.now())

    vendor = relationship("Vendor", back_populates="products")

    @property
    def vendor_name(self):
        return self.vendor.name if self.vendor else None
