"""Image storage (Supabase Storage, private bucket, short-lived signed URLs)."""
from __future__ import annotations

import logging
import threading
from typing import Any, Protocol

from app.core.errors import ServiceUnavailableError

logger = logging.getLogger("civicfix.storage")


class ImageStorage(Protocol):
    def upload(self, path: str, data: bytes, content_type: str) -> str: ...
    def download(self, path: str) -> bytes: ...
    def signed_url(self, path: str | None) -> str | None: ...
    def signed_urls(self, paths: list[str]) -> dict[str, str]: ...


def _extract_signed(resp: Any) -> str | None:
    if resp is None:
        return None
    if isinstance(resp, dict):
        return resp.get("signedURL") or resp.get("signedUrl") or resp.get("signed_url")
    return getattr(resp, "signed_url", None) or getattr(resp, "signedURL", None)


class SupabaseImageStorage:
    def __init__(self, client: Any, bucket: str, ttl: int) -> None:
        self.bucket = client.storage.from_(bucket)
        self.ttl = ttl

    def upload(self, path: str, data: bytes, content_type: str) -> str:
        try:
            self.bucket.upload(path, data, {"content-type": content_type, "upsert": "false",
                                            "cache-control": "3600"})
        except Exception as exc:
            logger.error("Image upload failed: %s", type(exc).__name__)
            raise ServiceUnavailableError("Image upload failed. Please try again.", code="upload_failed") from exc
        return path

    def download(self, path: str) -> bytes:
        return self.bucket.download(path)

    def signed_url(self, path: str | None) -> str | None:
        if not path:
            return None
        try:
            return _extract_signed(self.bucket.create_signed_url(path, self.ttl))
        except Exception as exc:  # missing object etc. — never break the page
            logger.warning("Could not sign URL: %s", type(exc).__name__)
            return None

    def signed_urls(self, paths: list[str]) -> dict[str, str]:
        paths = sorted({p for p in paths if p})
        if not paths:
            return {}
        try:
            items = self.bucket.create_signed_urls(paths, self.ttl)
        except Exception as exc:
            logger.warning("Could not sign URLs: %s", type(exc).__name__)
            return {}
        out: dict[str, str] = {}
        for item in items or []:
            path = item.get("path") if isinstance(item, dict) else getattr(item, "path", None)
            url = _extract_signed(item)
            if path and url:
                out[path] = url
        return out


class MemoryImageStorage:
    """Test-only storage."""

    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}

    def upload(self, path, data, content_type):
        self.objects[path] = (data, content_type)
        return path

    def download(self, path):
        return self.objects[path][0]

    def signed_url(self, path):
        return f"memory://{path}" if path else None

    def signed_urls(self, paths):
        return {p: f"memory://{p}" for p in paths if p}


_storage: ImageStorage | None = None
_lock = threading.Lock()


def get_storage() -> ImageStorage:
    global _storage
    if _storage is None:
        with _lock:
            if _storage is None:
                from app.core.config import get_settings
                from app.db.store import build_supabase_client
                s = get_settings()
                if s.data_backend == "memory":
                    _storage = MemoryImageStorage()
                else:
                    if not s.supabase_configured:
                        raise ServiceUnavailableError("Storage is not configured.", code="storage_not_configured")
                    _storage = SupabaseImageStorage(build_supabase_client(s.supabase_url, s.supabase_service_role_key),
                                                    s.storage_bucket, s.signed_url_ttl_seconds)
    return _storage


def set_storage(storage: ImageStorage | None) -> None:
    global _storage
    _storage = storage
