import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from app.models.user import User
from app.api.v1.routes.auth import require_staff

router = APIRouter(prefix="/uploads", tags=["uploads"])

UPLOAD_DIR = os.path.join("static", "uploads")
ALLOWED = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif"}
MAX_BYTES = 5 * 1024 * 1024


@router.post("/image")
async def upload_image(file: UploadFile = File(...), user: User = Depends(require_staff)):
    ext = ALLOWED.get(file.content_type)
    if not ext:
        raise HTTPException(400, "Only JPG, PNG, WEBP or GIF images are allowed")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(400, "Image too large (max 5 MB)")
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    name = uuid.uuid4().hex + ext
    with open(os.path.join(UPLOAD_DIR, name), "wb") as f:
        f.write(data)
    return {"url": f"/uploads/{name}"}