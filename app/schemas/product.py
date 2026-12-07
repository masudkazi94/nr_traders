from pydantic import BaseModel, Field

class ProductCreate(BaseModel):
    name: str = Field(min_length=1)
    description: str | None = None
    details: str | None = None
    image_url: str | None = None
    price: float = Field(gt=0)
    unit: str = Field(min_length=1)
    stock_qty: float = Field(ge=0)
    vendor_id: int | None = None   # owner must send it; vendors' own id is forced by the server

class ProductResponse(BaseModel):
    id: int
    vendor_id: int | None = None
    vendor_name: str | None = None
    name: str
    description: str | None = None
    details: str | None = None
    image_url: str | None = None
    price: float
    unit: str
    stock_qty: float
    is_active: int
    model_config = {"from_attributes": True}
