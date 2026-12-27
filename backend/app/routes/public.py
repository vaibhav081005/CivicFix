"""Public privacy-safe Civic Transparency endpoints (no auth required).

Exposes ONLY aggregate counts, anonymized coordinates, category/status/severity,
and simulated department names. Never exposes citizen IDs, names, emails,
descriptions, photos, or internal agent logs.
"""
from __future__ import annotations

from collections import Counter

from fastapi import APIRouter, Depends

from app.core.constants import CATEGORIES, INCIDENT_STATUSES, SEVERITIES
from app.db.store import Store, get_store
from app.services.sla import compute_sla

public_router = APIRouter(prefix="/public", tags=["public"])


@public_router.get("/overview")
def public_overview(store: Store = Depends(get_store)):
    incidents = store.select("incidents", order="created_at", desc=True, limit=1000)
    depts = {d["id"]: d["name"] for d in store.select("departments", order=None, limit=100)}
    by_status = Counter(i.get("status") for i in incidents)
    by_cat = Counter(i.get("category") for i in incidents)
    by_sev = Counter(i.get("severity") or "unscored" for i in incidents)
    by_dept = Counter(depts.get(i.get("department_id"), "Unassigned") for i in incidents)

    total = len(incidents)
    resolved = by_status["resolved"]
    resolution_rate = round((resolved / total) * 100, 1) if total > 0 else 0.0
    overdue = sum(1 for i in incidents if (compute_sla(i) or {}).get("is_overdue"))

    # Anonymized map pins — no citizen identity or raw description
    map_points = [
        {
            "id": i["id"],
            "title": i["title"] if i.get("is_demo_data") else f"{CATEGORIES.get(i.get('category', ''), 'Civic Issue')} Report",
            "category": i["category"],
            "category_label": CATEGORIES.get(i["category"], i["category"]),
            "severity": i.get("severity"),
            "status": i["status"],
            "latitude": i["latitude"],
            "longitude": i["longitude"],
            "created_at": i.get("created_at"),
            "is_demo_data": i.get("is_demo_data", False),
        }
        for i in incidents
        if i.get("latitude") is not None and i.get("longitude") is not None
    ]

    return {
        "disclaimer": "Hackathon prototype — aggregate statistics include simulated demonstration data.",
        "stats": {
            "total_complaints": total,
            "open_complaints": total - resolved - by_status["rejected"],
            "resolved_complaints": resolved,
            "critical_issues": by_sev["critical"],
            "overdue_sla": overdue,
            "resolution_rate": resolution_rate,
        },
        "categories": [
            {"category": k, "label": CATEGORIES.get(k, k), "count": v}
            for k, v in by_cat.most_common()
        ],
        "departments": [
            {"department": k, "count": v}
            for k, v in by_dept.most_common()
        ],
        "priorities": [
            {"priority": k, "count": by_sev[k]}
            for k in [*SEVERITIES, "unscored"]
            if by_sev[k] > 0
        ],
        "statuses": [
            {"status": s, "count": by_status[s]}
            for s in INCIDENT_STATUSES
            if by_status[s] > 0
        ],
        "map_points": map_points,
    }
