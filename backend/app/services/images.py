"""Image validation and safe upload helper (Pillow + magic-byte verification)."""
from __future__ import annotations

import io
import uuid

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import Settings
from app.core.errors import ValidationAppError
from app.db.storage import ImageStorage

ALLOWED_FORMATS: dict[str, tuple[str, str]] = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}


async def validate_and_upload_image(
    upload: UploadFile,
    *,
    owner_folder: str,
    storage: ImageStorage,
    settings: Settings,
) -> str:
    data = await upload.read(settings.max_upload_bytes + 1)
    if not data:
        raise ValidationAppError("Uploaded image file is empty.", code="empty_image")
    if len(data) > settings.max_upload_bytes:
        raise ValidationAppError(
            f"Image exceeds the maximum allowed size of {settings.max_upload_mb:.0f} MB.",
            code="image_too_large",
        )
    try:
        with Image.open(io.BytesIO(data)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_FORMATS:
                raise ValidationAppError("Only JPG, JPEG, PNG, and WEBP images are supported.",
                                         code="unsupported_image")
            ext, mime = ALLOWED_FORMATS[fmt]
            img = ImageOps.exif_transpose(img)
            # Re-encode cleanly to strip unsafe EXIF/metadata and bound dimensions
            if img.width > 1600 or img.height > 1600:
                img.thumbnail((1600, 1600))
            buf = io.BytesIO()
            if fmt == "JPEG":
                img.convert("RGB").save(buf, format="JPEG", quality=85, optimize=True)
            elif fmt == "PNG":
                img.save(buf, format="PNG", optimize=True)
            else:
                img.save(buf, format="WEBP", quality=85)
            cleaned = buf.getvalue()
    except ValidationAppError:
        raise
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationAppError("The uploaded file is not a valid image.", code="invalid_image") from exc

    path = f"{owner_folder}/{uuid.uuid4().hex}.{ext}"
    return storage.upload(path, cleaned, mime)
