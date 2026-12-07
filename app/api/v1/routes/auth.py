from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import (
    hash_password, verify_password, create_access_token, decode_token
)
from app.models.user import User
from app.schemas.user import UserRegister, UserLogin, UserResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

router = APIRouter(prefix="/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)


@router.post("/register", response_model=dict)
def register(data: UserRegister, db: Session = Depends(get_db)):
    if db.query(User).filter(User.phone == data.phone).first():
        raise HTTPException(400, "Phone already registered. Please login.")
    user = User(
        phone=data.phone,
        name=data.name,
        hashed_password=hash_password(data.password),
        role="customer",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": UserResponse.model_validate(user).model_dump(),
    }


@router.post("/login", response_model=dict)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.phone == data.phone).first()
    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(401, "Invalid phone or password")
    token = create_access_token(user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": UserResponse.model_validate(user).model_dump(),
    }


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User | None:
    if not creds:
        return None
    user_id = decode_token(creds.credentials)
    if not user_id:
        return None
    return db.query(User).filter(User.id == user_id).first()


def require_user(user: User | None = Depends(get_current_user)) -> User:
    if not user:
        raise HTTPException(401, "Not authenticated")
    return user


def require_owner(user: User = Depends(require_user)) -> User:
    if user.role != "owner":
        raise HTTPException(403, "Owner access required")
    return user


def require_vendor(user: User = Depends(require_user)) -> User:
    if user.role != "vendor" or not user.vendor_id:
        raise HTTPException(403, "Vendor access only")
    return user


def require_staff(user: User = Depends(require_user)) -> User:
    if user.role not in ("owner", "vendor"):
        raise HTTPException(403, "Staff access only")
    return user


@router.get("/me")
def me(user: User | None = Depends(get_current_user)):
    if not user:
        return {"user": None}
    return {"user": UserResponse.model_validate(user).model_dump()}


@router.post("/bootstrap-owner")
def bootstrap_owner(data: UserRegister, db: Session = Depends(get_db)):
    if db.query(User).filter(User.role == "owner").first():
        raise HTTPException(400, "Owner already exists")
    user = User(phone=data.phone, name=data.name,
                hashed_password=hash_password(data.password), role="owner")
    db.add(user); db.commit(); db.refresh(user)
    return {"message": "Owner created", "phone": user.phone}