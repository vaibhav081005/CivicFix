"""Duplicate detection engine (deterministic, explainable).

Signals and weights
-------------------
* Category match .............. 0.35  (1 if same category, else 0)
* Geographic proximity ........ 0.35  (1 - distance / radius, only inside the radius)
* Description similarity ...... 0.30  (see similarity.text_similarity)
* Time window ................. hard filter (only incidents created within N days)

score = 0.35 * category + 0.35 * proximity + 0.30 * text

* score >= DUPLICATE_LIKELY_THRESHOLD (0.75) -> "likely_duplicate"
* score >= DUPLICATE_THRESHOLD (0.55)        -> "possible_duplicate"
* otherwise not reported.

Candidates outside the search radius are never reported when both incidents
have coordinates. When the new incident has no coordinates, proximity is 0 and
the match can only be reported through category + text (flagged in the reason).
Nothing is merged, hidden or deleted — every match is stored for human review.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from app.agent.similarity import haversine_m, text_similarity

W_CATEGORY = 0.35
W_PROXIMITY = 0.35
W_TEXT = 0.30


@dataclass
class DuplicateConfig:
    radius_m: float = 300.0
    threshold: float = 0.55
    likely_threshold: float = 0.75
    window_days: int = 30


def _parse_ts(value) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def score_pair(incident: dict, other: dict, cfg: DuplicateConfig) -> dict | None:
    same_category = incident.get("category") == other.get("category")
    has_coords = all(v is not None for v in (incident.get("latitude"), incident.get("longitude"),
                                              other.get("latitude"), other.get("longitude")))
    distance = None
    proximity = 0.0
    if has_coords:
        distance = haversine_m(incident["latitude"], incident["longitude"], other["latitude"], other["longitude"])
        if distance > cfg.radius_m:
            return None
        proximity = max(0.0, 1.0 - distance / cfg.radius_m)
    elif incident.get("latitude") is not None and other.get("latitude") is None:
        return None  # cannot verify proximity of the older report; avoid noisy matches
    text = text_similarity(f"{incident.get('title', '')} {incident.get('description', '')}",
                           f"{other.get('title', '')} {other.get('description', '')}")
    score = round(W_CATEGORY * (1.0 if same_category else 0.0) + W_PROXIMITY * proximity + W_TEXT * text, 4)
    if score < cfg.threshold:
        return None
    reasons = []
    reasons.append("same category" if same_category else "different category")
    if distance is not None:
        reasons.append(f"{distance:.0f} m apart (radius {cfg.radius_m:.0f} m)")
    else:
        reasons.append("no coordinates on the new report — proximity not verified")
    reasons.append(f"description similarity {text:.2f}")
    recommendation = "likely_duplicate" if score >= cfg.likely_threshold else "possible_duplicate"
    return {
        "matched_incident_id": other["id"],
        "matched_title": other.get("title"),
        "matched_status": other.get("status"),
        "distance_meters": round(distance, 1) if distance is not None else None,
        "similarity_score": score,
        "signals": {"category_match": same_category, "proximity": round(proximity, 4), "text": text},
        "match_reason": "; ".join(reasons),
        "recommendation": recommendation,
        "review_recommendation": (
            "Likely the same issue — an administrator should review and consider linking the reports."
            if recommendation == "likely_duplicate"
            else "Possibly the same issue — administrator review recommended."),
    }


def find_duplicates(incident: dict, candidates: list[dict], cfg: DuplicateConfig,
                    now: datetime | None = None) -> list[dict]:
    now = now or datetime.now(timezone.utc)
    window_start = now - timedelta(days=cfg.window_days)
    matches = []
    for other in candidates:
        if other["id"] == incident["id"] or other.get("status") == "rejected":
            continue
        created = _parse_ts(other.get("created_at"))
        if created and created < window_start:
            continue
        m = score_pair(incident, other, cfg)
        if m:
            matches.append(m)
    matches.sort(key=lambda m: m["similarity_score"], reverse=True)
    return matches[:10]
