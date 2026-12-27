"""Auth/profile and notifications routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.core.errors import ForbiddenError, NotFoundError
from app.core.security import CurrentUser, get_current_user
from app.db.store import Store, get_store
from app.schemas.models import ProfileOut, ProfileUpdate

profile_router = APIRouter(prefix="/profile", tags=["profile"])
notifications_router = APIRouter(prefix="/notifications", tags=["notifications"])


@profile_router.get("/me", response_model=ProfileOut)
def get_me(user: CurrentUser = Depends(get_current_user)):
    return ProfileOut(id=user.id, full_name=user.full_name, email=user.email, role=user.role)


@profile_router.patch("/me", response_model=ProfileOut)
def update_me(body: ProfileUpdate, user: CurrentUser = Depends(get_current_user),
              store: Store = Depends(get_store)):
    updated = store.update("profiles", user.id, {"full_name": body.full_name.strip()})
    if not updated:
        raise NotFoundError("Profile not found.")
    return ProfileOut(id=updated["id"], full_name=updated.get("full_name"),
                      email=updated.get("email"), role=updated.get("role", "citizen"))


@notifications_router.get("")
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    user: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
):
    eq: dict = {"user_id": user.id}
    if unread_only:
        eq["is_read"] = False
    items = store.select("notifications", eq=eq, order="created_at", desc=True, limit=limit)
    unread_count = store.count("notifications", eq={"user_id": user.id, "is_read": False})
    return {"items": items, "unread_count": unread_count}


@notifications_router.patch("/{notification_id}/read")
def mark_read(notification_id: str, user: CurrentUser = Depends(get_current_user),
              store: Store = Depends(get_store)):
    n = store.get("notifications", notification_id)
    if not n:
        raise NotFoundError("Notification not found.")
    if n["user_id"] != user.id:
        raise ForbiddenError("You cannot modify another user's notification.")
    return store.update("notifications", notification_id, {"is_read": True}) or n


@notifications_router.patch("/read-all")
def mark_all_read(user: CurrentUser = Depends(get_current_user), store: Store = Depends(get_store)):
    unread = store.select("notifications", eq={"user_id": user.id, "is_read": False}, order=None, limit=500)
    for n in unread:
        store.update("notifications", n["id"], {"is_read": True})
    return {"updated": len(unread)}
