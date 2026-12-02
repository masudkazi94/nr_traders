from pydantic import BaseModel, Field


class OrderItemIn(BaseModel):
    product_id: int
    quantity: float = Field(gt=0)


class OrderCreate(BaseModel):
    customer_phone: str | None = None
    customer_name: str | None = None
    delivery_address: str | None = None
    payment_method: str | None = "COD"
    order_note: str | None = None
    items: list[OrderItemIn]


class OrderUpdate(BaseModel):
    items: list[OrderItemIn]


class OrderItemOut(BaseModel):
    product_id: int
    product_name: str
    quantity: float
    price: float
    line_total: float


class OrderResponse(BaseModel):
    id: int
    customer_phone: str
    customer_name: str
    delivery_address: str | None = None
    status: str
    total_amount: float
    created_at: str | None = None
    items: list[OrderItemOut]