"""Incidents routes (citizen submission, tracking, admin management, image upload)."""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, File, Query, UploadFile

from app.agent.orchestrator import run_investigation
from app.core.config import Settings, get_settings
from app.core.constants import CATEGORIES, INCIDENT_STATUSES, SEVERITIES
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationAppError
from app.core.security import CurrentUser, get_current_user, require_admin
from app.db.storage import ImageStorage, get_storage
from app.db.store import Store, get_store
from app.schemas.models import DuplicateReview, IncidentCreate, IncidentPatch
from app.services.domain import add_update, change_incident_status, notify_admins, notify_user
from app.services.images import validate_and_upload_image
from app.services.sla import compute_sla

incidents_router = APIRouter(prefix="/incidents", tags=["incidents"])


def _enrich_incidents(items: list[dict], store: Store, storage: ImageStorage) -> list[dict]:
    if not items:
        return items
    depts = {d["id"]: d["name"] for d in store.select("departments", order=None, limit=100)}
    img_paths = [i["image_url"] for i in items if i.get("image_url")]
    signed = storage.signed_urls(img_paths) if img_paths else {}
    # Collect citizen names only if present
    citizen_ids = {i["citizen_id"] for i in items if i.get("citizen_id")}
    profiles = {}
    if citizen_ids:
        for p in store.select("profiles", in_={"id": list(citizen_ids)}, order=None, limit=len(citizen_ids)):
            profiles[p["id"]] = p.get("full_name") or p.get("email") or "Citizen"
    for inc in items:
        inc["category_label"] = CATEGORIES.get(inc.get("category", ""), inc.get("category"))
        inc["department_name"] = depts.get(inc.get("department_id"))
        inc["image_signed_url"] = signed.get(inc["image_url"]) if inc.get("image_url") else None
        inc["citizen_name"] = profiles.get(inc.get("citizen_id")) if inc.get("citizen_id") else ("Demo Seed" if inc.get("is_demo_data") else "Unknown")
        inc["sla"] = compute_sla(inc)
    return items


@incidents_router.post("/upload-image")
async def upload_incident_image(
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
    storage: ImageStorage = Depends(get_storage),
    settings: Settings = Depends(get_settings),
):
    path = await validate_and_upload_image(file, owner_folder=user.id, storage=storage, settings=settings)
    return {"image_url": path, "signed_url": storage.signed_url(path)}


@incidents_router.post("", status_code=201)
def create_incident(
    body: IncidentCreate,
    background_tasks: BackgroundTasks,
    auto_investigate: bool = Query(default=True),
    user: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
    settings: Settings = Depends(get_settings),
):
    # Idempotency check (guards against double-submit)
    if body.client_request_id:
        existing = store.select(
            "incidents",
            eq={"citizen_id": user.id, "client_request_id": body.client_request_id},
            order=None, limit=1,
        )
        if existing:
            return _enrich_incidents(existing, store, storage)[0]

    # Ensure citizens can only reference their own uploaded image path
    if body.image_url and not user.is_admin and not body.image_url.startswith(f"{user.id}/"):
        raise ValidationAppError("Invalid image path.", code="invalid_image_path")

    inc = store.insert("incidents", {
        "citizen_id": user.id,
        "title": body.title.strip(),
        "description": body.description.strip(),
        "category": body.category,
        "image_url": body.image_url,
        "latitude": body.latitude,
        "longitude": body.longitude,
        "address": body.address.strip() if body.address else None,
        "additional_info": body.additional_info.strip() if body.additional_info else None,
        "status": "submitted",
        "severity": None,
        "client_request_id": body.client_request_id,
        "is_demo_data": False,
    })

    add_update(store, inc["id"], "Complaint submitted by citizen.", actor_type="citizen",
               updated_by=user.id, old_status=None, new_status="submitted")
    notify_user(store, user.id, "Complaint submitted",
                f"We received your complaint “{inc['title']}”. AI investigation will begin shortly.", inc["id"])
    notify_admins(store, "New civic complaint submitted",
                  f"New {CATEGORIES.get(inc['category'], inc['category'])} report: “{inc['title']}”.", inc["id"])

    if auto_investigate:
        background_tasks.add_task(
            run_investigation,
            store=store,
            storage=storage,
            settings=settings,
            incident_id=inc["id"],
        )

    return _enrich_incidents([inc], store, storage)[0]


@incidents_router.get("")
def list_incidents(
    status: str | None = Query(default=None),
    category: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    search: str | None = Query(default=None),
    has_coords: bool | None = Query(default=None),
    sort_by: str = Query(default="created_at"),
    sort_dir: str = Query(default="desc"),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    eq: dict = {}
    if not user.is_admin:
        eq["citizen_id"] = user.id
    if status and status in INCIDENT_STATUSES:
        eq["status"] = status
    if category and category in CATEGORIES:
        eq["category"] = category
    if severity and severity in SEVERITIES:
        eq["severity"] = severity
    neq: dict = {}
    if has_coords is True:
        neq["latitude"] = None
    elif has_coords is False:
        eq["latitude"] = None

    order_field = sort_by if sort_by in ("created_at", "updated_at", "title", "status", "severity", "category") else "created_at"
    desc = sort_dir.lower() != "asc"
    search_arg = (("title", "description", "address"), search) if search and search.strip() else None

    items = store.select(
        "incidents", eq=eq or None, neq=neq or None, search=search_arg,
        order=order_field, desc=desc, limit=limit, offset=offset,
    )
    total = store.count("incidents", eq=eq or None, neq=neq or None, search=search_arg)
    return {"items": _enrich_incidents(items, store, storage), "total": total, "limit": limit, "offset": offset}


@incidents_router.get("/{incident_id}")
def get_incident(
    incident_id: str,
    user: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    inc = store.get("incidents", incident_id)
    if not inc:
        raise NotFoundError("Incident not found.")
    if not user.is_admin and inc.get("citizen_id") != user.id:
        raise ForbiddenError("You do not have permission to view this complaint.")

    enriched = _enrich_incidents([inc], store, storage)[0]

    # Timeline updates (hide internal notes from citizens)
    updates_eq: dict = {"incident_id": incident_id}
    if not user.is_admin:
        updates_eq["is_internal"] = False
    updates = store.select("incident_updates", eq=updates_eq, order="created_at", desc=False, limit=200)
    for u in updates:
        if u.get("image_url"):
            u["image_signed_url"] = storage.signed_url(u["image_url"])

    # Work orders (citizens see basic summary; admins see full details)
    wos = store.select("work_orders", eq={"incident_id": incident_id}, order="created_at", desc=True, limit=20)
    depts = {d["id"]: d["name"] for d in store.select("departments", order=None, limit=100)}
    teams = {t["id"]: t["team_name"] for t in store.select("teams", order=None, limit=200)}
    for wo in wos:
        wo["department_name"] = depts.get(wo.get("department_id"))
        wo["team_name"] = teams.get(wo.get("team_id"))
        if wo.get("completion_image_url"):
            wo["completion_image_signed_url"] = storage.signed_url(wo["completion_image_url"])
    if not user.is_admin:
        wos = [
            {
                "id": wo["id"],
                "department_name": wo["department_name"],
                "team_name": wo["team_name"],
                "priority": wo["priority"],
                "approval_status": wo["approval_status"],
                "work_status": wo["work_status"],
                "completion_notes": wo.get("completion_notes"),
                "completion_image_signed_url": wo.get("completion_image_signed_url"),
                "completed_at": wo.get("completed_at"),
                "created_at": wo["created_at"],
            }
            for wo in wos
        ]

    # Latest agent run summary (full logs & duplicates are admin-only)
    runs = store.select("agent_runs", eq={"incident_id": incident_id}, order="started_at", desc=True, limit=1)
    latest_run = runs[0] if runs else None

    response: dict = {
        "incident": enriched,
        "updates": updates,
        "work_orders": wos,
    }
    if user.is_admin:
        response["latest_agent_run"] = latest_run
        response["duplicate_count"] = store.count("duplicate_matches", eq={"incident_id": incident_id})
    elif latest_run:
        r = latest_run.get("result") or {}
        response["ai_overview"] = {
            "mode": r.get("effective_mode") or latest_run.get("mode"),
            "status": latest_run.get("status"),
            "summary": r.get("summary"),
            "severity": (r.get("severity") or {}).get("severity"),
            "department_name": (r.get("department") or {}).get("department_name"),
            "duplicates_found": r.get("duplicates_found", 0),
            "fallback_used": r.get("fallback_used", False),
            "finished_at": latest_run.get("finished_at"),
        }
    return response


@incidents_router.patch("/{incident_id}")
def patch_incident(
    incident_id: str,
    body: IncidentPatch,
    user: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
):
    inc = store.get("incidents", incident_id)
    if not inc:
        raise NotFoundError("Incident not found.")

    patch: dict = {}
    if body.severity is not None:
        patch["severity"] = body.severity
    if body.department_id is not None:
        if not store.get("departments", body.department_id):
            raise NotFoundError("Department not found.")
        patch["department_id"] = body.department_id

    if patch:
        inc = store.update("incidents", incident_id, patch) or inc

    if body.status is not None and body.status != inc["status"]:
        inc = change_incident_status(store, inc, body.status, actor_type="admin",
                                     actor_id=user.id, message=body.message)
    elif body.message:
        add_update(store, incident_id, body.message, actor_type="admin", updated_by=user.id)
        notify_user(store, inc.get("citizen_id"), "Update on your complaint",
                    f"“{inc['title']}”: {body.message}", incident_id)

    return _enrich_incidents([inc], store, storage)[0]


@incidents_router.post("/{incident_id}/investigate")
def investigate_incident(
    incident_id: str,
    mode: str | None = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
    settings: Settings = Depends(get_settings),
):
    inc = store.get("incidents", incident_id)
    if not inc:
        raise NotFoundError("Incident not found.")
    if not user.is_admin and inc.get("citizen_id") != user.id:
        raise ForbiddenError("You do not have permission to investigate this complaint.")
    if inc["status"] in ("resolved", "rejected"):
        raise ConflictError("Resolved or rejected complaints cannot be re-investigated.")
    run = run_investigation(
        store=store, storage=storage, settings=settings,
        incident_id=incident_id,
        requested_mode=mode if user.is_admin else None,
    )
    return {"run": run}


@incidents_router.get("/{incident_id}/logs")
def get_incident_logs(
    incident_id: str,
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    if not store.get("incidents", incident_id):
        raise NotFoundError("Incident not found.")
    runs = store.select("agent_runs", eq={"incident_id": incident_id}, order="started_at", desc=True, limit=10)
    logs = store.select("agent_logs", eq={"incident_id": incident_id}, order="created_at", desc=False, limit=300)
    return {"runs": runs, "logs": logs}


@incidents_router.get("/{incident_id}/duplicates")
def get_incident_duplicates(
    incident_id: str,
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    if not store.get("incidents", incident_id):
        raise NotFoundError("Incident not found.")
    matches = store.select("duplicate_matches", eq={"incident_id": incident_id},
                           order="similarity_score", desc=True, limit=50)
    for m in matches:
        other = store.get("incidents", m["matched_incident_id"])
        if other:
            m["matched_incident"] = {
                "id": other["id"],
                "title": other["title"],
                "description": (other.get("description") or "")[:240],
                "category": other["category"],
                "category_label": CATEGORIES.get(other["category"], other["category"]),
                "status": other["status"],
                "severity": other.get("severity"),
                "address": other.get("address"),
                "latitude": other.get("latitude"),
                "longitude": other.get("longitude"),
                "created_at": other.get("created_at"),
            }
    return {"items": matches}


@incidents_router.patch("/{incident_id}/duplicates/{match_id}")
def review_duplicate(
    incident_id: str,
    match_id: str,
    body: DuplicateReview,
    user: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    m = store.get("duplicate_matches", match_id)
    if not m or m["incident_id"] != incident_id:
        raise NotFoundError("Duplicate match not found.")
    updated = store.update("duplicate_matches", match_id, {
        "review_status": body.review_status,
        "reviewed_by": user.id,
    })
    return updated
