from app.core.database import Base, engine
# Make sure this line imports Vendor
from app.models import User, Product, Order, OrderItem, Vendor 

Base.metadata.create_all(bind=engine)
print("Tables created successfully")