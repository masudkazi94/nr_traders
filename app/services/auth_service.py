from sqlalchemy.orm import Session
from fastapi import HTTPException
from app.repositories.user_repo import UserRepository
from app.core.security import hash_password, verify_password, create_access_token

user_repo = UserRepository()

class AuthService:
    def register(self, db: Session, phone: str, name: str, password: str):
        if user_repo.get_by_phone(db, phone):
            raise HTTPException(400, "Phone already registered")
        user = user_repo.create(db, phone, name, hash_password(password))
        return {"access_token": create_access_token(user.id), "user": user}

    def login(self, db: Session, phone: str, password: str):
        user = user_repo.get_by_phone(db, phone)
        if not user or not verify_password(password, user.hashed_password):
            raise HTTPException(401, "Invalid credentials")
        return {"access_token": create_access_token(user.id), "user": user}