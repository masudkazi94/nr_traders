from pydantic import BaseModel, Field


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    price: float = Field(gt=0)
    unit: str = Field(min_length=1, max_length=20)
    stock_qty: float = Field(ge=0)


class ProductResponse(BaseModel):
    id: int
    name: str
    price: float
    unit: str
    stock_qty: float
    is_active: int
    model_config = {"from_attributes": True}