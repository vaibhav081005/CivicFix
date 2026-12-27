"""Pydantic request & response schemas."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.core.constants import Category, IncidentStatus, Severity, WorkStatus


# ---------------------------------------------------------------------------
# Profile
# ---------------------------------------------------------------------------
class ProfileOut(BaseModel):
    id: str
    full_name: str | None = None
    email: str | None = None
    role: Literal["citizen", "admin"] = "citizen"


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)


# ---------------------------------------------------------------------------
# Incidents
# ---------------------------------------------------------------------------
class IncidentCreate(BaseModel):
    title: str = Field(min_length=5, max_length=150)
    description: str = Field(min_length=10, max_length=4000)
    category: Category
    image_url: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    address: str | None = Field(default=None, max_length=300)
    additional_info: str | None = Field(default=None, max_length=2000)
    client_request_id: str | None = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def _coords_pair(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        return self


class IncidentPatch(BaseModel):
    """Admin-only manual overrides (status changes validated by state machine)."""
    status: IncidentStatus | None = None
    severity: Severity | None = None
    department_id: str | None = None
    message: str | None = Field(default=None, max_length=1000)


class DuplicateReview(BaseModel):
    review_status: Literal["pending", "confirmed_duplicate", "not_duplicate"]


# ---------------------------------------------------------------------------
# Departments & Teams
# ---------------------------------------------------------------------------
class DepartmentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    supported_categories: list[Category] = Field(default_factory=list)
    description: str | None = Field(default=None, max_length=1000)
    is_active: bool = True


class TeamCreate(BaseModel):
    department_id: str
    team_name: str = Field(min_length=2, max_length=120)
    service_area: str | None = Field(default=None, max_length=200)
    skills: list[str] = Field(default_factory=list)
    availability: Literal["available", "busy", "offline"] = "available"
    description: str | None = Field(default=None, max_length=1000)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    service_radius_km: float = Field(default=8.0, gt=0, le=100)


class TeamUpdate(BaseModel):
    availability: Literal["available", "busy", "offline"] | None = None
    service_area: str | None = Field(default=None, max_length=200)
    skills: list[str] | None = None
    description: str | None = Field(default=None, max_length=1000)
    team_name: str | None = Field(default=None, min_length=2, max_length=120)


# ---------------------------------------------------------------------------
# Work Orders
# ---------------------------------------------------------------------------
class WorkOrderCreate(BaseModel):
    incident_id: str
    department_id: str | None = None
    team_id: str | None = None
    task_description: str = Field(min_length=5, max_length=4000)
    priority: Severity = "medium"


class WorkOrderApprove(BaseModel):
    department_id: str | None = None
    team_id: str | None = None
    note: str | None = Field(default=None, max_length=1000)


class WorkOrderReject(BaseModel):
    rejection_reason: str = Field(min_length=5, max_length=1000)


class WorkOrderStatusUpdate(BaseModel):
    work_status: WorkStatus
    team_id: str | None = None
    note: str | None = Field(default=None, max_length=1000)
    completion_image_url: str | None = None
    completion_notes: str | None = Field(default=None, max_length=2000)
