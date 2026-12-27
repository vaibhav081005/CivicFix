"""Authentication & authorization dependencies.

Every request must carry a Supabase access token (``Authorization: Bearer``).
Verification order:
  1. Asymmetric tokens (ES256/RS256) -> verified locally against the project's JWKS.
  2. HS256 tokens + JWT_SECRET configured -> verified locally with the secret.
  3. Otherwise -> verified remotely with Supabase Auth (GET /auth/v1/user).
The user's ROLE is always read from the `profiles` table on the server —
never from client-supplied data or user-editable metadata.
"""
from __future__ import annotations

import hashlib
import logging
import threading
import time
from dataclasses import dataclass

import httpx
import jwt
from fastapi import Depends, Header

from app.core.config import get_settings
from app.core.errors import ForbiddenError, ServiceUnavailableError, UnauthorizedError
from app.db.store import Store, get_store

logger = logging.getLogger("civicfix.auth")


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: str | None
    role: str
    full_name: str | None = None

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"


_jwks_client: jwt.PyJWKClient | None = None
_remote_cache: dict[str, tuple[float, dict]] = {}
_cache_lock = threading.Lock()


def _jwks() -> jwt.PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        s = get_settings()
        _jwks_client = jwt.PyJWKClient(f"{s.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json",
                                       cache_keys=True, lifespan=3600)
    return _jwks_client


def _verify_remote(token: str) -> dict:
    s = get_settings()
    key = hashlib.sha256(token.encode()).hexdigest()
    now = time.time()
    with _cache_lock:
        hit = _remote_cache.get(key)
        if hit and hit[0] > now:
            return hit[1]
    if not s.supabase_url:
        raise ServiceUnavailableError("Authentication is not configured on the server.")
    try:
        r = httpx.get(f"{s.supabase_url.rstrip('/')}/auth/v1/user",
                      headers={"apikey": s.supabase_anon_key or s.supabase_service_role_key,
                               "Authorization": f"Bearer {token}"}, timeout=10)
    except httpx.HTTPError as exc:
        raise ServiceUnavailableError("Authentication service unreachable.") from exc
    if r.status_code != 200:
        raise UnauthorizedError("Invalid or expired session. Please sign in again.")
    data = r.json()
    claims = {"sub": data["id"], "email": data.get("email")}
    with _cache_lock:
        _remote_cache[key] = (now + 60, claims)
    return claims


def verify_token(token: str) -> dict:
    s = get_settings()
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Malformed authentication token.") from exc
    alg = header.get("alg", "")
    try:
        if alg in ("ES256", "RS256", "EdDSA") and s.supabase_url:
            signing_key = _jwks().get_signing_key_from_jwt(token)
            claims = jwt.decode(token, signing_key.key, algorithms=[alg], audience="authenticated")
        elif alg == "HS256" and s.jwt_secret:
            claims = jwt.decode(token, s.jwt_secret, algorithms=["HS256"], audience="authenticated")
        else:
            return _verify_remote(token)
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Session expired. Please sign in again.", code="token_expired") from exc
    except jwt.PyJWKClientError:
        return _verify_remote(token)
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid authentication token.") from exc
    if not claims.get("sub"):
        raise UnauthorizedError("Invalid authentication token.")
    return claims


def get_current_user(authorization: str | None = Header(default=None),
                     store: Store = Depends(get_store)) -> CurrentUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise UnauthorizedError("Authentication required.")
    token = authorization.split(" ", 1)[1].strip()
    claims = verify_token(token)
    user_id = claims["sub"]
    profile = store.get("profiles", user_id)
    if profile is None:
        # Normally created by the on_auth_user_created trigger; self-heal as CITIZEN only.
        profile = store.insert("profiles", {"id": user_id, "email": claims.get("email"),
                                            "full_name": "", "role": "citizen"})
    return CurrentUser(id=user_id, email=profile.get("email") or claims.get("email"),
                       role=profile.get("role", "citizen"), full_name=profile.get("full_name"))


def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if not user.is_admin:
        raise ForbiddenError("Administrator access required.")
    return user
