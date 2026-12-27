"""Agent routes (investigation trigger, status, recent global activity)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.agent.orchestrator import run_investigation
from app.core.config import Settings, get_settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError
from app.core.security import CurrentUser, get_current_user, require_admin
from app.db.storage import ImageStorage, get_storage
from app.db.store import Store, get_store

agent_router = APIRouter(prefix="/agent", tags=["agent"])


@agent_router.post("/investigate/{incident_id}")
def trigger_investigation(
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
        raise ForbiddenError("You do not have permission to run an investigation for this complaint.")
    if inc["status"] in ("resolved", "rejected"):
        raise ConflictError("Resolved or rejected complaints cannot be re-investigated.")
    run = run_investigation(
        store=store, storage=storage, settings=settings,
        incident_id=incident_id,
        requested_mode=mode if user.is_admin else None,
    )
    return {"run": run}


@agent_router.get("/status/{incident_id}")
def get_agent_status(
    incident_id: str,
    user: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
):
    inc = store.get("incidents", incident_id)
    if not inc:
        raise NotFoundError("Incident not found.")
    if not user.is_admin and inc.get("citizen_id") != user.id:
        raise ForbiddenError("You do not have permission to view this complaint.")
    runs = store.select("agent_runs", eq={"incident_id": incident_id}, order="started_at", desc=True, limit=1)
    latest = runs[0] if runs else None
    if not latest:
        return {"status": "none", "run": None, "steps": []}
    if not user.is_admin:
        # Citizens see a simplified status without internal tool payloads
        return {
            "status": latest["status"],
            "mode": latest["mode"],
            "started_at": latest.get("started_at"),
            "finished_at": latest.get("finished_at"),
            "steps": [],
        }
    logs = store.select("agent_logs", eq={"run_id": latest["id"]}, order="step_index", desc=False, limit=100)
    return {"status": latest["status"], "run": latest, "steps": logs}


@agent_router.post("/investigate-pending")
def investigate_pending_batch(
    limit: int = Query(default=10, ge=1, le=20),
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
    storage: ImageStorage = Depends(get_storage),
    settings: Settings = Depends(get_settings),
):
    """Admin-only batch triage: runs the AI agent on all `submitted` complaints."""
    pending = store.select("incidents", eq={"status": "submitted"}, order="created_at", desc=False, limit=limit)
    results = []
    for inc in pending:
        try:
            run = run_investigation(store=store, storage=storage, settings=settings, incident_id=inc["id"])
            res = run.get("result") or {}
            results.append({
                "incident_id": inc["id"],
                "title": inc["title"],
                "status": run.get("status"),
                "severity": (res.get("severity") or {}).get("severity"),
                "duplicates_found": res.get("duplicates_found", 0),
                "work_order_id": res.get("work_order_id"),
            })
        except Exception as exc:
            results.append({
                "incident_id": inc["id"],
                "title": inc["title"],
                "status": "error",
                "error": str(exc),
            })
    return {"processed": len(results), "items": results}


@agent_router.get("/activity")
def recent_agent_activity(
    limit: int = Query(default=25, ge=1, le=100),
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    logs = store.select("agent_logs", order="created_at", desc=True, limit=limit)
    inc_ids = {l["incident_id"] for l in logs if l.get("incident_id")}
    titles = {}
    if inc_ids:
        for i in store.select("incidents", in_={"id": list(inc_ids)}, order=None, limit=len(inc_ids)):
            titles[i["id"]] = i.get("title")
    for l in logs:
        l["incident_title"] = titles.get(l.get("incident_id"))
    return {"items": logs}
