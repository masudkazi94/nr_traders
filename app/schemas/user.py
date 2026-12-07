from pydantic import BaseModel, Field


class UserRegister(BaseModel):
    phone: str = Field(pattern=r"^[0-9]{10}$")
    name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=6)


class UserLogin(BaseModel):
    phone: str
    password: str


class UserResponse(BaseModel):
    id: int
    phone: str
    name: str
    role: str
    vendor_id: int | None = None
    model_config = {"from_attributes": True}
