"""Departments and teams routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.core.errors import NotFoundError
from app.core.security import CurrentUser, get_current_user, require_admin
from app.db.store import Store, get_store
from app.schemas.models import DepartmentCreate, TeamCreate, TeamUpdate

departments_router = APIRouter(prefix="/departments", tags=["departments"])
teams_router = APIRouter(prefix="/teams", tags=["teams"])


@departments_router.get("")
def list_departments(
    active_only: bool = Query(default=False),
    _: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
):
    eq = {"is_active": True} if active_only else None
    items = store.select("departments", eq=eq, order="name", desc=False, limit=100)
    return {"items": items}


@departments_router.post("", status_code=201)
def create_department(
    body: DepartmentCreate,
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    return store.insert("departments", {
        "name": body.name.strip(),
        "supported_categories": list(body.supported_categories),
        "description": body.description,
        "is_active": body.is_active,
        "is_demo_data": True,
    })


@teams_router.get("")
def list_teams(
    department_id: str | None = Query(default=None),
    availability: str | None = Query(default=None),
    _: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
):
    eq: dict = {}
    if department_id:
        eq["department_id"] = department_id
    if availability:
        eq["availability"] = availability
    teams = store.select("teams", eq=eq or None, order="team_name", desc=False, limit=200)
    depts = {d["id"]: d["name"] for d in store.select("departments", order=None, limit=100)}
    for t in teams:
        t["department_name"] = depts.get(t.get("department_id"))
    return {"items": teams}


@teams_router.post("", status_code=201)
def create_team(
    body: TeamCreate,
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    if not store.get("departments", body.department_id):
        raise NotFoundError("Department not found.")
    return store.insert("teams", {
        "department_id": body.department_id,
        "team_name": body.team_name.strip(),
        "service_area": body.service_area,
        "skills": body.skills,
        "availability": body.availability,
        "description": body.description,
        "latitude": body.latitude,
        "longitude": body.longitude,
        "service_radius_km": body.service_radius_km,
        "is_demo_data": True,
    })


@teams_router.patch("/{team_id}")
def update_team(
    team_id: str,
    body: TeamUpdate,
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    if not store.get("teams", team_id):
        raise NotFoundError("Team not found.")
    patch = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    if not patch:
        return store.get("teams", team_id)
    return store.update("teams", team_id, patch)
