"""Domain constants and state machines."""
from __future__ import annotations

from typing import Literal

Category = Literal[
    "road_damage", "garbage_overflow", "water_leakage", "drainage_blockage",
    "broken_streetlight", "public_infrastructure", "pedestrian_safety", "other",
]
CATEGORIES: dict[str, str] = {
    "road_damage": "Road Damage / Pothole",
    "garbage_overflow": "Garbage Overflow",
    "water_leakage": "Water Leakage",
    "drainage_blockage": "Drainage Blockage",
    "broken_streetlight": "Broken Streetlight",
    "public_infrastructure": "Public Infrastructure Damage",
    "pedestrian_safety": "Pedestrian Safety",
    "other": "Other Civic Issues",
}

Severity = Literal["low", "medium", "high", "critical"]
SEVERITIES = ["low", "medium", "high", "critical"]
SEVERITY_RANK = {s: i for i, s in enumerate(SEVERITIES)}

IncidentStatus = Literal[
    "submitted", "investigating", "awaiting_approval", "assigned", "in_progress", "resolved", "rejected",
]
INCIDENT_STATUSES = ["submitted", "investigating", "awaiting_approval", "assigned", "in_progress",
                     "resolved", "rejected"]

# Allowed incident status transitions (validated on every change)
INCIDENT_TRANSITIONS: dict[str, set[str]] = {
    "submitted": {"investigating", "awaiting_approval", "rejected"},
    "investigating": {"awaiting_approval", "submitted", "rejected"},
    "awaiting_approval": {"investigating", "assigned", "rejected"},
    "assigned": {"in_progress", "awaiting_approval", "rejected"},
    "in_progress": {"resolved", "assigned"},
    "resolved": {"in_progress"},          # re-open by an administrator
    "rejected": {"submitted"},            # re-open by an administrator
}

# Transitions the AI agent itself may perform (everything else is human-only)
AGENT_ALLOWED_TRANSITIONS: set[tuple[str, str]] = {
    ("submitted", "investigating"),
    ("awaiting_approval", "investigating"),
    ("investigating", "awaiting_approval"),
    ("investigating", "submitted"),
}

ApprovalStatus = Literal["pending", "approved", "rejected"]
WorkStatus = Literal["pending", "assigned", "in_progress", "completed", "cancelled"]

# Work status transitions (only for approved work orders, except cancel)
WORK_TRANSITIONS: dict[str, set[str]] = {
    "pending": {"assigned", "cancelled"},
    "assigned": {"in_progress", "pending", "cancelled"},
    "in_progress": {"completed", "assigned", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}

WORK_TO_INCIDENT_STATUS = {
    "assigned": "assigned",
    "in_progress": "in_progress",
    "completed": "resolved",
}

STATUS_LABELS = {
    "submitted": "Submitted",
    "investigating": "Investigating",
    "awaiting_approval": "Awaiting Approval",
    "assigned": "Assigned",
    "in_progress": "In Progress",
    "resolved": "Resolved",
    "rejected": "Rejected",
}


def can_transition(old: str, new: str) -> bool:
    return new in INCIDENT_TRANSITIONS.get(old, set())
