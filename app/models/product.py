from sqlalchemy import Column, Integer, String, Numeric, DateTime
from sqlalchemy.sql import func
from app.core.database import Base


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    price = Column(Numeric(10, 2), nullable=False)
    unit = Column(String, nullable=False)
    stock_qty = Column(Numeric(10, 2), default=0)
    is_active = Column(Integer, default=1)
    created_at = Column(DateTime, server_default=func.now())