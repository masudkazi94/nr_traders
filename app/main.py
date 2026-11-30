from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from app.api.v1.routes import auth, products, orders, admin
from app.services.sse import stream_orders_response

app = FastAPI(title="Kirana Store API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router,     prefix="/api/v1")
app.include_router(products.router, prefix="/api/v1")
app.include_router(orders.router,   prefix="/api/v1")
app.include_router(admin.router,    prefix="/api/v1")   # ← ADD THIS


@app.get("/api/v1/orders/stream")
async def stream_orders():
    return await stream_orders_response()


STATIC_DIR = "static"
if os.path.isdir(STATIC_DIR):
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")