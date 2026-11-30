from app.core.database import Base, engine
from app.models import User, Product, Order, OrderItem

Base.metadata.create_all(bind=engine)
print("Tables created successfully")