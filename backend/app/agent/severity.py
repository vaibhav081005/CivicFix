"""Transparent, deterministic severity scoring (rule version: civicfix-severity-v1).

This is a prototype heuristic for prioritising review — it is NOT an official
municipal severity classification. Gemini (or demo analysis) may extract facts;
the final recommendation is always computed here.

Score = category base
      + safety indicators (sum, capped at 50)
      + visible damage   (none 0 / minor 5 / moderate 12 / severe 20)
      + obstruction      (10 if reported)
      + public exposure  (affected people: >=50 -> 15, >=10 -> 10, >=1 -> 5)
      + sensitive facility proximity (10, ONLY when supported by data)

Bands: >= 70 critical, >= 45 high, >= 25 medium, else low.
Floors: electrical_hazard / fire_risk / structural_collapse_risk -> at least
"high"; any of those together with injury_reported -> "critical".
"""
from __future__ import annotations

import re

from app.core.constants import SEVERITY_RANK

RULE_VERSION = "civicfix-severity-v1"

CATEGORY_BASE = {
    "road_damage": 15, "pedestrian_safety": 15, "drainage_blockage": 14, "water_leakage": 12,
    "garbage_overflow": 10, "broken_streetlight": 10, "public_infrastructure": 10, "other": 5,
}

INDICATOR_POINTS = {
    "traffic_hazard": 20,
    "pedestrian_hazard": 18,
    "electrical_hazard": 30,
    "fire_risk": 30,
    "structural_collapse_risk": 30,
    "open_pit_or_manhole": 25,
    "injury_reported": 25,
    "flooding": 18,
    "health_hazard": 15,
    "vulnerable_users": 12,
    "night_visibility_risk": 12,
    "water_wastage": 8,
}
SAFETY_INDICATORS = list(INDICATOR_POINTS)
SAFETY_CAP = 50

DAMAGE_POINTS = {"none": 0, "minor": 5, "moderate": 12, "severe": 20, "unknown": 0}
FLOOR_HIGH = {"electrical_hazard", "fire_risk", "structural_collapse_risk"}

# Keyword-derived indicators: applied by the backend regardless of AI output so
# that obvious hazards stated by the citizen are never dropped.
KEYWORD_INDICATORS: list[tuple[str, str]] = [
    (r"\b(live|exposed|hanging|naked)\s+wires?\b|\belectrocut|\bspark", "electrical_hazard"),
    (r"\bfire\b|\bsmoke\b|\bburning\b", "fire_risk"),
    (r"\bcollaps|\bcave[- ]?in\b|\bcrack(ed|s)?\s+(wall|bridge|structure)", "structural_collapse_risk"),
    (r"\bopen\s+(manhole|pit|drain|chamber)\b|\bmissing\s+(manhole|cover)", "open_pit_or_manhole"),
    (r"\binjur|\baccident|\bfell\b|\btripped\b|\bhurt\b|\bbleeding\b", "injury_reported"),
    (r"\bflood|\bwater[- ]?logg|\bwaterlogg|\boverflow(ing)?\s+(drain|sewage)", "flooding"),
    (r"\bsewage\b|\bstink|\bsmell|\bmosquito|\bdisease|\brats?\b|\bstench", "health_hazard"),
    (r"\bschool|\bchildren\b|\bkids\b|\belderly\b|\bhospital|\bsenior citizens?\b", "vulnerable_users"),
    (r"\bdark\b|\bat night\b|\bno light|\bpitch black", "night_visibility_risk"),
    (r"\btwo[- ]wheelers?\b|\bvehicles?\b|\btraffic\b|\bswerv|\bbikes?\b|\blane\b", "traffic_hazard"),
    (r"\bpedestrian|\bfootpath|\bsidewalk|\bwalk(ing|ers)?\b|\bslipper", "pedestrian_hazard"),
    (r"\bwast(age|ing)\s+water|\bclean water|\bcontinuously leak", "water_wastage"),
]
OBSTRUCTION_RE = re.compile(r"\bblock(ed|ing)\b|\bobstruct|\bcannot pass\b|\bstuck\b|\bclosed\b", re.I)
SENSITIVE_RE = re.compile(r"\b(school|hospital|clinic|bus stop|railway station|market)\b", re.I)


def keyword_indicators(text: str) -> list[str]:
    found = []
    for pattern, indicator in KEYWORD_INDICATORS:
        if re.search(pattern, text or "", re.I) and indicator not in found:
            found.append(indicator)
    return found


def _band(score: int) -> str:
    if score >= 70:
        return "critical"
    if score >= 45:
        return "high"
    if score >= 25:
        return "medium"
    return "low"


def assess_severity(*, category: str, safety_indicators: list[str] | None = None, description: str = "",
                    affected_people: int | None = None, visible_damage: str | None = None,
                    obstruction: bool | None = None, near_sensitive_facility: bool | None = None) -> dict:
    factors: list[dict] = []

    base = CATEGORY_BASE.get(category, CATEGORY_BASE["other"])
    factors.append({"factor": "category_base", "points": base, "reason": f"Base weight for category '{category}'."})

    provided = [i for i in (safety_indicators or []) if i in INDICATOR_POINTS]
    derived = [i for i in keyword_indicators(description) if i not in provided]
    indicators = provided + derived
    raw_safety = sum(INDICATOR_POINTS[i] for i in indicators)
    safety = min(raw_safety, SAFETY_CAP)
    if indicators:
        factors.append({
            "factor": "safety_indicators", "points": safety,
            "reason": (f"Indicators: {', '.join(indicators)}"
                       + (f" (keyword-derived: {', '.join(derived)})" if derived else "")
                       + (f"; capped at {SAFETY_CAP}" if raw_safety > SAFETY_CAP else "")),
        })

    dmg = (visible_damage or "unknown").lower()
    dmg_points = DAMAGE_POINTS.get(dmg, 0)
    if dmg_points:
        factors.append({"factor": "visible_damage", "points": dmg_points, "reason": f"Visible damage assessed as {dmg}."})

    if obstruction is None:
        obstruction = bool(OBSTRUCTION_RE.search(description or ""))
    if obstruction:
        factors.append({"factor": "obstruction", "points": 10, "reason": "Obstruction of road/path reported."})

    if affected_people:
        pts = 15 if affected_people >= 50 else 10 if affected_people >= 10 else 5
        factors.append({"factor": "public_exposure", "points": pts,
                        "reason": f"Approximately {affected_people} people reported as affected."})

    if near_sensitive_facility:
        factors.append({"factor": "sensitive_facility", "points": 10,
                        "reason": "Report places the issue near a sensitive public facility."})

    score = sum(f["points"] for f in factors)
    severity = _band(score)
    floor_reason = None
    critical_combo = FLOOR_HIGH & set(indicators)
    if critical_combo and "injury_reported" in indicators and SEVERITY_RANK[severity] < SEVERITY_RANK["critical"]:
        severity, floor_reason = "critical", f"{', '.join(sorted(critical_combo))} with a reported injury."
    elif critical_combo and SEVERITY_RANK[severity] < SEVERITY_RANK["high"]:
        severity, floor_reason = "high", f"Hazard floor applied for {', '.join(sorted(critical_combo))}."

    explanation = (f"Score {score} → {severity.upper()} under rule set {RULE_VERSION}. "
                   + " ".join(f"+{f['points']} {f['factor']}" for f in factors)
                   + (f". Floor: {floor_reason}" if floor_reason else ""))
    return {
        "severity": severity,
        "score": score,
        "factors": factors,
        "indicators_used": indicators,
        "floor_applied": floor_reason,
        "rule_version": RULE_VERSION,
        "explanation": explanation,
        "disclaimer": "Prototype prioritisation heuristic — not an official municipal classification.",
    }


def mentions_sensitive_facility(text: str) -> bool:
    return bool(SENSITIVE_RE.search(text or ""))
