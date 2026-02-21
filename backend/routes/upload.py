from fastapi import APIRouter, UploadFile, File, HTTPException
import shutil
import os
import uuid
from typing import Dict

router = APIRouter()

UPLOAD_DIR = "uploads"

# Maximum file size: 10 MB
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB in bytes

# Whitelisted image extensions
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"}

# Ensure upload directory exists
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.post("/upload", response_model=Dict[str, str])
async def upload_image(file: UploadFile = File(...)):
    """
    Upload an image file and return its URL.
    Validates file size (max 10 MB) and extension (image types only).
    """
    try:
        # --- Extension whitelist check ---
        _, ext = os.path.splitext(file.filename or "")
        if ext.lower() not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"File type '{ext}' is not allowed. Allowed: {sorted(ALLOWED_EXTENSIONS)}",
            )

        # --- Read file content and enforce size limit ---
        content = await file.read()
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds the maximum allowed size of {MAX_FILE_SIZE // (1024 * 1024)} MB",
            )

        # --- MIME type check via magic bytes (no external dependency) ---
        MAGIC_BYTES: dict[bytes, str] = {
            b"\xff\xd8\xff": "image/jpeg",
            b"\x89PNG": "image/png",
            b"GIF8": "image/gif",
            b"RIFF": "image/webp",   # WebP starts with RIFF....WEBP
        }
        detected = None
        for magic, mime in MAGIC_BYTES.items():
            if content[: len(magic)] == magic:
                detected = mime
                break
        # SVG is XML — check for xml/svg header
        if detected is None and content.lstrip()[:4] in (b"<svg", b"<?xm"):
            detected = "image/svg+xml"

        if detected is None and ext.lower() not in {".svg"}:
            raise HTTPException(
                status_code=400,
                detail="File content does not match an accepted image format",
            )

        # --- Save file ---
        filename = f"{uuid.uuid4()}{ext.lower()}"
        file_path = os.path.join(UPLOAD_DIR, filename)
        with open(file_path, "wb") as buffer:
            buffer.write(content)

        return {"url": f"/uploads/{filename}"}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
