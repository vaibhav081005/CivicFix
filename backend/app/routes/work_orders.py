"""Work order routes with strict human-approval enforcement."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.core.constants import WORK_TO_INCIDENT_STATUS, WORK_TRANSITIONS
from app.core.errors import ConflictError, NotFoundError, ValidationAppError
from app.core.security import CurrentUser, require_admin
from app.db.storage import ImageStorage, get_storage
from app.db.store import Store, get_store, utcnow_iso
from app.schemas.models import (
    WorkOrderApprove,
    WorkOrderCreate,
    WorkOrderReject,
    WorkOrderStatusUpdate,
)
from app.services.domain import add_update, change_incident_status, notify_user

work_orders_router = APIRouter(prefix="/work-orders", tags=["work-orders"])


def _enrich_work_orders(items: list[dict], store: Store, storage: ImageStorage) -> list[dict]:
    if not items:
        return items
    depts = {d["id"]: d["name"] for d in store.select("departments", order=None, limit=100)}
    teams = {t["id"]: t["team_name"] for t in store.select("teams", order=None, limit=200)}
    inc_ids = {w["incident_id"] for w in items if w.get("incident_id")}
    incidents = {}
    if inc_ids:
        for i in store.select("incidents", in_={"id": list(inc_ids)}, order=None, limit=len(inc_ids)):
            incidents[i["id"]] = i
    for w in items:
        w["department_name"] = depts.get(w.get("department_id"))
        w["team_name"] = teams.get(w.get("team_id"))
        inc = incidents.get(w.get("incident_id"))
        w["incident_title"] = inc.get("title") if inc else None
        w["incident_address"] = inc.get("address") if inc else None
        w["incident_status"] = inc.get("status") if inc else None
        if w.get("completion_image_url"):
            w["completion_image_signed_url"] = storage.signed_url(w["completion_image_url"])
    return items


@work_orders_router.get("")
def list_work_orders(
    approval_status: str | None = Query(default=None),
    work_status: str | None = Query(default=None),
    department_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    eq: dict = {}
    if approval_status:
        eq["approval_status"] = approval_status
    if work_status:
        eq["work_status"] = work_status
    if department_id:
        eq["department_id"] = department_id
    items = store.select("work_orders", eq=eq or None, order="created_at", desc=True, limit=limit, offset=offset)
    total = store.count("work_orders", eq=eq or None)
    return {"items": _enrich_work_orders(items, store, storage), "total": total, "limit": limit, "offset": offset}


@work_orders_router.post("", status_code=201)
def create_work_order(
    body: WorkOrderCreate,
    user: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    inc = store.get("incidents", body.incident_id)
    if not inc:
        raise NotFoundError("Incident not found.")
    if body.department_id and not store.get("departments", body.department_id):
        raise NotFoundError("Department not found.")
    if body.team_id and not store.get("teams", body.team_id):
        raise NotFoundError("Team not found.")
    wo = store.insert("work_orders", {
        "incident_id": body.incident_id,
        "department_id": body.department_id,
        "team_id": body.team_id,
        "task_description": body.task_description.strip(),
        "priority": body.priority,
        "approval_status": "pending",
        "work_status": "pending",
        "created_by_agent": False,
    })
    add_update(store, inc["id"], "Work order created by administrator (pending approval).",
               actor_type="admin", updated_by=user.id)
    return _enrich_work_orders([wo], store, storage)[0]


@work_orders_router.post("/{work_order_id}/approve")
def approve_work_order(
    work_order_id: str,
    body: WorkOrderApprove | None = None,
    user: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    wo = store.get("work_orders", work_order_id)
    if not wo:
        raise NotFoundError("Work order not found.")
    if wo["approval_status"] != "pending":
        raise ConflictError(f"Work order is already '{wo['approval_status']}'.",
                            code="work_order_already_decided")

    dept_id = (body.department_id if body and body.department_id else wo.get("department_id"))
    team_id = (body.team_id if body and body.team_id else wo.get("team_id"))
    if dept_id and not store.get("departments", dept_id):
        raise NotFoundError("Department not found.")
    if team_id and not store.get("teams", team_id):
        raise NotFoundError("Team not found.")

    new_work_status = "assigned" if team_id else "pending"
    updated = store.update("work_orders", work_order_id, {
        "approval_status": "approved",
        "work_status": new_work_status,
        "department_id": dept_id,
        "team_id": team_id,
        "approved_by": user.id,
        "approved_at": utcnow_iso(),
    }, expect={"approval_status": "pending"})
    if not updated:
        raise ConflictError("Work order was modified concurrently. Refresh and retry.")

    inc = store.get("incidents", wo["incident_id"])
    if inc:
        note = (body.note.strip() if body and body.note else "")
        if inc["status"] in ("awaiting_approval", "submitted", "investigating"):
            msg = "Work order approved by administrator"
            if team_id:
                msg += " and demonstration team assigned"
            if note:
                msg += f". Note: {note}"
            try:
                change_incident_status(store, inc, "assigned" if team_id else "awaiting_approval",
                                       actor_type="admin", actor_id=user.id, message=msg)
            except ValidationAppError:
                add_update(store, inc["id"], msg, actor_type="admin", updated_by=user.id)
        else:
            add_update(store, inc["id"], f"Work order approved. {note}".strip(),
                       actor_type="admin", updated_by=user.id)
        notify_user(store, inc.get("citizen_id"), "Work order approved",
                    f"An administrator approved the work order for “{inc['title']}”.", inc["id"])

    return _enrich_work_orders([updated], store, storage)[0]


@work_orders_router.post("/{work_order_id}/reject")
def reject_work_order(
    work_order_id: str,
    body: WorkOrderReject,
    user: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    wo = store.get("work_orders", work_order_id)
    if not wo:
        raise NotFoundError("Work order not found.")
    if wo["approval_status"] != "pending":
        raise ConflictError(f"Work order is already '{wo['approval_status']}'.",
                            code="work_order_already_decided")

    reason = body.rejection_reason.strip()
    updated = store.update("work_orders", work_order_id, {
        "approval_status": "rejected",
        "work_status": "cancelled",
        "rejection_reason": reason,
        "approved_by": user.id,
        "approved_at": utcnow_iso(),
    }, expect={"approval_status": "pending"})
    if not updated:
        raise ConflictError("Work order was modified concurrently. Refresh and retry.")

    inc = store.get("incidents", wo["incident_id"])
    if inc:
        if inc["status"] in ("awaiting_approval", "submitted", "investigating"):
            change_incident_status(store, inc, "rejected", actor_type="admin", actor_id=user.id,
                                   message=f"Proposed work order rejected. Reason: {reason}")
        else:
            add_update(store, inc["id"], f"Work order rejected. Reason: {reason}",
                       actor_type="admin", updated_by=user.id)
        notify_user(store, inc.get("citizen_id"), "Work order rejected",
                    f"The work order for “{inc['title']}” was rejected: {reason}", inc["id"])

    return _enrich_work_orders([updated], store, storage)[0]


@work_orders_router.patch("/{work_order_id}/status")
def update_work_order_status(
    work_order_id: str,
    body: WorkOrderStatusUpdate,
    user: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    wo = store.get("work_orders", work_order_id)
    if not wo:
        raise NotFoundError("Work order not found.")
    if wo["approval_status"] != "approved" and body.work_status != "cancelled":
        raise ValidationAppError("Only approved work orders can progress to assigned, in progress, or completed.",
                                 code="approval_required")

    old_ws = wo["work_status"]
    new_ws = body.work_status
    patch: dict = {}

    if body.team_id is not None:
        if not store.get("teams", body.team_id):
            raise NotFoundError("Team not found.")
        patch["team_id"] = body.team_id

    if new_ws != old_ws:
        allowed = WORK_TRANSITIONS.get(old_ws, set())
        if new_ws not in allowed:
            raise ValidationAppError(f"Invalid work status transition: '{old_ws}' → '{new_ws}'.",
                                     code="invalid_work_transition")
        patch["work_status"] = new_ws
        if new_ws == "completed":
            patch["completed_at"] = utcnow_iso()

    if body.completion_image_url is not None:
        patch["completion_image_url"] = body.completion_image_url
    if body.completion_notes is not None:
        patch["completion_notes"] = body.completion_notes.strip()

    updated = store.update("work_orders", work_order_id, patch) if patch else wo

    inc = store.get("incidents", wo["incident_id"])
    if inc:
        target_inc_status = WORK_TO_INCIDENT_STATUS.get(new_ws) if new_ws != old_ws else None
        msg = (body.note.strip() if body.note else None) or (
            f"Work order status updated to {new_ws.replace('_', ' ')}."
        )
        if target_inc_status and target_inc_status != inc["status"]:
            try:
                change_incident_status(store, inc, target_inc_status, actor_type="admin",
                                       actor_id=user.id, message=msg)
            except ValidationAppError:
                add_update(store, inc["id"], msg, actor_type="admin", updated_by=user.id,
                           image_url=body.completion_image_url)
        elif body.note or body.completion_image_url or body.team_id:
            add_update(store, inc["id"], msg, actor_type="admin", updated_by=user.id,
                       image_url=body.completion_image_url)

        if new_ws == "completed" and body.completion_image_url:
            # Ensure image is attached to timeline if change_incident_status didn't add it
            if target_inc_status:
                add_update(store, inc["id"], "Resolution evidence photograph uploaded.",
                           actor_type="admin", updated_by=user.id, image_url=body.completion_image_url)

    return _enrich_work_orders([updated or wo], store, storage)[0]
