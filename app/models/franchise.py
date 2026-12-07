from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.sql import func
from app.core.database import Base

class FranchiseLead(Base):
    __tablename__ = "franchise_leads"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    shop_name = Column(String, nullable=True)
    city = Column(String, nullable=True)
    message = Column(String, nullable=True)
    status = Column(String, default="new") # new / contacted
    created_at = Column(DateTime, server_default=func.now())