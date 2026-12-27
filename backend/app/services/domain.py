"""Shared domain helpers: timeline, notifications and validated status changes."""
from __future__ import annotations

import logging

from app.core.constants import AGENT_ALLOWED_TRANSITIONS, STATUS_LABELS, can_transition
from app.core.errors import ConflictError, ValidationAppError
from app.db.store import Store

logger = logging.getLogger("civicfix.domain")


def add_update(store: Store, incident_id: str, message: str, *, actor_type: str = "system",
               updated_by: str | None = None, old_status: str | None = None, new_status: str | None = None,
               is_internal: bool = False, image_url: str | None = None) -> dict:
    return store.insert("incident_updates", {
        "incident_id": incident_id, "message": message[:2000], "actor_type": actor_type,
        "updated_by": updated_by, "old_status": old_status, "new_status": new_status,
        "is_internal": is_internal, "image_url": image_url,
    })


def notify_user(store: Store, user_id: str | None, title: str, message: str, incident_id: str | None = None) -> None:
    if not user_id:
        return  # demo incidents have no citizen owner
    try:
        store.insert("notifications", {"user_id": user_id, "incident_id": incident_id,
                                       "title": title[:160], "message": message[:1000],
                                       "is_read": False})
    except Exception:  # notifications must never break the main workflow
        logger.warning("Failed to create notification")


def notify_admins(store: Store, title: str, message: str, incident_id: str | None = None) -> None:
    try:
        admins = store.select("profiles", eq={"role": "admin"}, order=None, limit=200)
    except Exception:
        logger.warning("Could not load administrators for notification")
        return
    for a in admins:
        notify_user(store, a["id"], title, message, incident_id)


CITIZEN_STATUS_MESSAGES = {
    "investigating": "Your complaint is being investigated by the CivicFix AI agent.",
    "awaiting_approval": "Investigation complete. A proposed work order is awaiting administrator review.",
    "assigned": "A demonstration field team has been assigned to your complaint.",
    "in_progress": "Work on your complaint has started.",
    "resolved": "Your complaint has been marked as resolved by an administrator.",
    "rejected": "Your complaint was reviewed and rejected by an administrator.",
    "submitted": "Your complaint has been returned to the submitted queue.",
}


def change_incident_status(store: Store, incident: dict, new_status: str, *, actor_type: str,
                           actor_id: str | None = None, message: str | None = None,
                           notify: bool = True, is_internal: bool = False) -> dict:
    """Validate and apply an incident status transition atomically (optimistic check)."""
    old = incident["status"]
    if old == new_status:
        return incident
    if actor_type == "agent":
        if (old, new_status) not in AGENT_ALLOWED_TRANSITIONS:
            raise ValidationAppError(f"The AI agent may not change status from '{old}' to '{new_status}'.",
                                     code="agent_transition_forbidden")
    elif not can_transition(old, new_status):
        raise ValidationAppError(f"Invalid status transition: '{old}' → '{new_status}'.",
                                 code="invalid_transition")
    updated = store.update("incidents", incident["id"], {"status": new_status}, expect={"status": old})
    if updated is None:
        raise ConflictError("The complaint was modified by someone else. Refresh and try again.",
                            code="stale_status")
    add_update(store, incident["id"],
               message or f"Status changed from {STATUS_LABELS.get(old, old)} to {STATUS_LABELS.get(new_status)}.",
               actor_type=actor_type, updated_by=actor_id, old_status=old, new_status=new_status,
               is_internal=is_internal)
    if notify and not is_internal:
        notify_user(store, incident.get("citizen_id"), f"Complaint {STATUS_LABELS.get(new_status)}",
                    f"“{incident.get('title')}”: {CITIZEN_STATUS_MESSAGES.get(new_status, 'Status updated.')}",
                    incident["id"])
    return updated
