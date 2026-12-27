"""Department recommendation and team matching (deterministic)."""
from __future__ import annotations

from app.agent.similarity import haversine_m

# Configurable category -> (primary department, alternative department)
CATEGORY_DEPARTMENT_MAP: dict[str, tuple[str, str | None]] = {
    "road_damage": ("Road Maintenance", "Public Infrastructure"),
    "garbage_overflow": ("Solid Waste Management", None),
    "water_leakage": ("Water Supply", "Drainage Management"),
    "drainage_blockage": ("Drainage Management", "Water Supply"),
    "broken_streetlight": ("Electrical Maintenance", None),
    "public_infrastructure": ("Public Infrastructure", None),
    "pedestrian_safety": ("Public Infrastructure", "Road Maintenance"),
    "other": ("Public Infrastructure", None),
}


def recommend_department(category: str, departments: list[dict]) -> dict:
    active = [d for d in departments if d.get("is_active", True)]
    by_name = {d["name"].lower(): d for d in active}
    primary_name, alt_name = CATEGORY_DEPARTMENT_MAP.get(category, CATEGORY_DEPARTMENT_MAP["other"])
    primary = by_name.get(primary_name.lower())
    reason = f"Category '{category}' maps to {primary_name} in the configured routing table."
    if primary is None:
        # Fall back to any active department that declares support for the category
        supporting = [d for d in active if category in (d.get("supported_categories") or [])]
        primary = supporting[0] if supporting else None
        reason = (f"Mapped department '{primary_name}' is unavailable; selected a department that lists "
                  f"'{category}' as supported." if primary else
                  f"No active department supports '{category}'.")
    alternative = by_name.get(alt_name.lower()) if alt_name else None
    if alternative and primary and alternative["id"] == primary["id"]:
        alternative = None
    return {
        "department_id": primary["id"] if primary else None,
        "department_name": primary["name"] if primary else None,
        "reason": reason,
        "alternative_department_id": alternative["id"] if alternative else None,
        "alternative_department_name": alternative["name"] if alternative else None,
    }


def rank_teams(teams: list[dict], *, department_id: str, category: str,
               latitude: float | None, longitude: float | None) -> list[dict]:
    """Score = availability (available 50 / busy 15) + skill match 25 + service-area proximity (0..25).
    Offline teams are excluded."""
    ranked = []
    for t in teams:
        if t.get("department_id") != department_id or t.get("availability") == "offline":
            continue
        skills = t.get("skills") or []
        skill_match = category in skills
        distance_km = None
        in_area = None
        proximity_pts = 0.0
        if latitude is not None and longitude is not None and t.get("latitude") is not None:
            distance_km = haversine_m(latitude, longitude, t["latitude"], t["longitude"]) / 1000
            radius = float(t.get("service_radius_km") or 8)
            in_area = distance_km <= radius
            proximity_pts = max(0.0, 25 * (1 - distance_km / radius)) if in_area else 0.0
        score = (50 if t.get("availability") == "available" else 15) + (25 if skill_match else 0) + proximity_pts
        ranked.append({
            "team_id": t["id"],
            "team_name": t["team_name"],
            "availability": t.get("availability"),
            "service_area": t.get("service_area"),
            "service_area_match": in_area,
            "distance_km": round(distance_km, 2) if distance_km is not None else None,
            "matching_skills": [s for s in skills if s == category or category.split("_")[0] in s],
            "is_demo_data": t.get("is_demo_data", True),
            "score": round(score, 1),
        })
    ranked.sort(key=lambda r: r["score"], reverse=True)
    return ranked
