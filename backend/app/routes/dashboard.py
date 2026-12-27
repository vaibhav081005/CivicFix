"""Dashboard analytics routes (all figures computed live from database records)."""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query

from app.core.constants import CATEGORIES, INCIDENT_STATUSES, SEVERITIES
from app.core.security import CurrentUser, get_current_user, require_admin
from app.db.store import Store, get_store
from app.services.sla import compute_sla

dashboard_router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@dashboard_router.get("/stats")
def get_stats(
    user: CurrentUser = Depends(get_current_user),
    store: Store = Depends(get_store),
):
    if not user.is_admin:
        # Citizen-scoped KPIs only
        mine = store.select("incidents", eq={"citizen_id": user.id}, order=None, limit=2000)
        by_status = Counter(i.get("status") for i in mine)
        return {
            "scope": "citizen",
            "total_complaints": len(mine),
            "pending_complaints": by_status["submitted"] + by_status["awaiting_approval"],
            "investigating_complaints": by_status["investigating"],
            "active_complaints": by_status["assigned"] + by_status["in_progress"],
            "resolved_complaints": by_status["resolved"],
            "rejected_complaints": by_status["rejected"],
        }

    incidents = store.select("incidents", order=None, limit=5000)
    work_orders = store.select("work_orders", order=None, limit=5000)
    by_status = Counter(i.get("status") for i in incidents)
    by_severity = Counter(i.get("severity") for i in incidents if i.get("severity"))
    total = len(incidents)
    resolved = by_status["resolved"]
    resolution_rate = round((resolved / total) * 100, 1) if total > 0 else 0.0

    pending_approvals = sum(1 for w in work_orders if w.get("approval_status") == "pending")
    active_work_orders = sum(
        1 for w in work_orders
        if w.get("approval_status") == "approved" and w.get("work_status") in ("pending", "assigned", "in_progress")
    )
    completed_work_orders = sum(1 for w in work_orders if w.get("work_status") == "completed")
    sla_overdue_count = sum(1 for i in incidents if (compute_sla(i) or {}).get("is_overdue"))

    return {
        "scope": "admin",
        "total_complaints": total,
        "new_complaints": by_status["submitted"],
        "under_investigation": by_status["investigating"],
        "awaiting_approval": by_status["awaiting_approval"],
        "critical_issues": by_severity["critical"],
        "high_issues": by_severity["high"],
        "pending_approvals": pending_approvals,
        "active_work_orders": active_work_orders,
        "completed_work_orders": completed_work_orders,
        "resolved_complaints": resolved,
        "rejected_complaints": by_status["rejected"],
        "resolution_rate": resolution_rate,
        "sla_overdue_count": sla_overdue_count,
        "by_status": {s: by_status[s] for s in INCIDENT_STATUSES},
        "by_severity": {s: by_severity[s] for s in SEVERITIES},
    }


@dashboard_router.get("/trends")
def get_trends(
    days: int = Query(default=14, ge=7, le=90),
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    now = datetime.now(timezone.utc).date()
    start = now - timedelta(days=days - 1)
    buckets: dict[str, dict] = {
        (start + timedelta(days=i)).isoformat(): {"date": (start + timedelta(days=i)).isoformat(), "submitted": 0, "resolved": 0}
        for i in range(days)
    }
    incidents = store.select("incidents", gte={"created_at": start.isoformat()}, order="created_at", desc=False, limit=5000)
    for inc in incidents:
        raw = str(inc.get("created_at") or "")[:10]
        if raw in buckets:
            buckets[raw]["submitted"] += 1
            if inc.get("status") == "resolved":
                buckets[raw]["resolved"] += 1
    return {"days": days, "items": list(buckets.values())}


@dashboard_router.get("/category-distribution")
def get_category_distribution(
    _: CurrentUser = Depends(require_admin),
    store: Store = Depends(get_store),
):
    incidents = store.select("incidents", order=None, limit=5000)
    depts = {d["id"]: d["name"] for d in store.select("departments", order=None, limit=100)}
    by_cat = Counter(i.get("category") for i in incidents)
    by_dept = Counter(depts.get(i.get("department_id"), "Unassigned") for i in incidents)
    by_sev = Counter(i.get("severity") or "unscored" for i in incidents)
    by_status = Counter(i.get("status") for i in incidents)

    # Geographic hotspots (rounded to ~1 km grid cells, only for real coordinates)
    hotspots: dict[tuple[float, float], int] = defaultdict(int)
    for i in incidents:
        if i.get("latitude") is not None and i.get("longitude") is not None:
            key = (round(float(i["latitude"]), 2), round(float(i["longitude"]), 2))
            hotspots[key] += 1

    return {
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
            for k in ("critical", "high", "medium", "low", "unscored")
            if by_sev[k] > 0
        ],
        "statuses": [
            {"status": s, "count": by_status[s]}
            for s in INCIDENT_STATUSES
            if by_status[s] > 0
        ],
        "hotspots": [
            {"lat": lat, "lng": lng, "count": count}
            for (lat, lng), count in sorted(hotspots.items(), key=lambda x: x[1], reverse=True)[:10]
        ],
    }
