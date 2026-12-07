from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
from app.core.database import init_db, SessionLocal
from app.core.security import decode_token
from app.models.user import User
from app.api.v1.routes import auth, products, orders, admin, vendor_portal, franchise, uploads
from app.api.v1.routes.uploads import UPLOAD_DIR
from app.services.sse import stream_orders_response

init_db()  # creates new tables + adds any missing columns to existing ones

app = FastAPI(title="N.R. Mart API", version="2.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# Must be declared BEFORE the orders router, otherwise "/orders/{order_id}" swallows "/orders/stream".
# EventSource cannot send headers, so the owner's token is passed as ?token=
@app.get("/api/v1/orders/stream")
async def stream_orders(token: str):
    uid = decode_token(token)
    db = SessionLocal()
    try:
        user = db.get(User, uid) if uid else None
        ok = bool(user and user.role == "owner")
    finally:
        db.close()
    if not ok:
        raise HTTPException(401, "Owner access required")
    return await stream_orders_response()


for r in (auth, products, orders, admin, vendor_portal, franchise, uploads):
    app.include_router(r.router, prefix="/api/v1")

STATIC_DIR = "static"
os.makedirs(UPLOAD_DIR, exist_ok=True)
if os.path.isdir(STATIC_DIR):
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
