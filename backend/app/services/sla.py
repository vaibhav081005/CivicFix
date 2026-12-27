"""Prototype SLA calculation (simulated municipal response guidelines)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

# Target resolution windows in hours (clearly labelled as prototype guidelines)
SLA_HOURS: dict[str, int] = {
    "critical": 4,
    "high": 24,
    "medium": 72,
    "low": 168,  # 7 days
}


def compute_sla(incident: dict, now: datetime | None = None) -> dict | None:
    severity = incident.get("severity")
    if not severity or severity not in SLA_HOURS:
        return None
    if incident.get("status") in ("resolved", "rejected"):
        return {
            "target_hours": SLA_HOURS[severity],
            "due_at": None,
            "remaining_hours": 0,
            "is_overdue": False,
            "label": "Closed",
            "disclaimer": "Simulated prototype SLA guideline",
        }
    raw = incident.get("created_at")
    if not raw:
        return None
    try:
        created = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
    except ValueError:
        return None

    now = now or datetime.now(timezone.utc)
    target_hours = SLA_HOURS[severity]
    due = created + timedelta(hours=target_hours)
    remaining_h = round((due - now).total_seconds() / 3600, 1)
    is_overdue = remaining_h < 0
    if is_overdue:
        abs_h = abs(remaining_h)
        label = f"Overdue {int(abs_h)}h" if abs_h < 48 else f"Overdue {int(abs_h // 24)}d"
    elif remaining_h < 24:
        label = f"{max(1, int(round(remaining_h)))}h left"
    else:
        label = f"{int(round(remaining_h / 24))}d left"

    return {
        "target_hours": target_hours,
        "due_at": due.isoformat(),
        "remaining_hours": remaining_h,
        "is_overdue": is_overdue,
        "label": label,
        "disclaimer": "Simulated prototype SLA guideline",
    }
