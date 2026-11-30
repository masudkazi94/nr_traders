from sqlalchemy.orm import Session
from app.models.user import User

class UserRepository:
    def get_by_phone(self, db: Session, phone: str) -> User | None:
        return db.query(User).filter(User.phone == phone).first()

    def create(self, db: Session, phone: str, name: str, hashed_password: str) -> User:
        user = User(phone=phone, name=name, hashed_password=hashed_password)
        db.add(user)
        db.commit()
        db.refresh(user)
        return user