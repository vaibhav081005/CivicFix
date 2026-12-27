"""Complaint analysis: structured schema, DEMO (simulated) analyser and rule-based fallback."""
from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.agent.severity import SAFETY_INDICATORS, keyword_indicators, mentions_sensitive_facility
from app.core.constants import CATEGORIES


class ComplaintAnalysis(BaseModel):
    """Structured output requested from Gemini (and produced by the demo analyser)."""
    extracted_issue: str = Field(description="One-sentence statement of the civic issue.")
    suggested_category: str = Field(description="One of the CivicFix category keys.")
    main_problem: str = Field(description="The core problem in a few words.")
    relevant_objects: list[str] = Field(default_factory=list)
    visual_observations: list[str] = Field(default_factory=list,
                                           description="What is visible in the photograph; empty if no image.")
    visible_damage_level: Literal["none", "minor", "moderate", "severe", "unknown"] = "unknown"
    safety_indicators: list[str] = Field(default_factory=list)
    obstruction_reported: bool = False
    near_sensitive_facility: bool = False
    location_details: str | None = None
    affected_people: int | None = None
    missing_information: list[str] = Field(default_factory=list)
    confidence: float = Field(ge=0, le=1)
    uncertainty_explanation: str = ""
    image_analyzed: bool = False

    @field_validator("suggested_category")
    @classmethod
    def _cat(cls, v: str) -> str:
        return v if v in CATEGORIES else "other"

    @field_validator("safety_indicators")
    @classmethod
    def _ind(cls, v: list[str]) -> list[str]:
        return [i for i in dict.fromkeys(v) if i in SAFETY_INDICATORS]

    @field_validator("affected_people")
    @classmethod
    def _people(cls, v):
        return v if v is None or 0 <= v <= 1_000_000 else None


CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "road_damage": ["pothole", "pot hole", "road damage", "crater", "asphalt", "road surface", "cracked road", "speed breaker"],
    "garbage_overflow": ["garbage", "trash", "waste", "dustbin", "bin", "litter", "dump", "rubbish"],
    "water_leakage": ["leak", "pipeline", "pipe burst", "water wastage", "tap", "water supply", "burst"],
    "drainage_blockage": ["drain", "sewage", "gutter", "nala", "water logging", "waterlogging", "manhole", "clog"],
    "broken_streetlight": ["streetlight", "street light", "lamp post", "light pole", "lights not working", "dark"],
    "public_infrastructure": ["bench", "bus shelter", "railing", "bridge", "wall", "signage", "park", "public toilet"],
    "pedestrian_safety": ["footpath", "sidewalk", "pedestrian", "zebra crossing", "slab", "walkway"],
}

_PEOPLE_RE = re.compile(r"(\d{1,6})\s*(?:\+\s*)?(people|persons|residents|families|households|students|children|commuters)",
                        re.I)


def _keyword_category(text: str) -> tuple[str, int]:
    t = text.lower()
    best, hits = "other", 0
    for cat, words in CATEGORY_KEYWORDS.items():
        n = sum(1 for w in words if w in t)
        if n > hits:
            best, hits = cat, n
    return best, hits


def _damage_level(text: str) -> str:
    t = text.lower()
    if re.search(r"\b(huge|massive|very deep|collapsed|completely|dangerous|severe)\b", t):
        return "severe"
    if re.search(r"\b(deep|large|big|wide|broken|burst|overflowing)\b", t):
        return "moderate"
    if re.search(r"\b(small|minor|slight|little)\b", t):
        return "minor"
    return "unknown"


def rule_based_analysis(incident: dict, *, source_note: str) -> ComplaintAnalysis:
    """Deterministic keyword analysis. Used for DEMO mode and as a labelled fallback
    when Gemini is unavailable. It never inspects the image."""
    text = f"{incident.get('title', '')}. {incident.get('description', '')}. {incident.get('additional_info') or ''}"
    kw_cat, hits = _keyword_category(text)
    submitted = incident.get("category") or "other"
    suggested = submitted if submitted != "other" else kw_cat
    people_match = _PEOPLE_RE.search(text)
    missing = []
    if not incident.get("image_url"):
        missing.append("No photograph was provided.")
    if incident.get("latitude") is None:
        missing.append("No map coordinates were provided.")
    if not incident.get("address"):
        missing.append("No street address was provided.")
    if len((incident.get("description") or "").split()) < 12:
        missing.append("Description is brief; size/extent of the problem is unclear.")
    agreement = kw_cat == submitted
    confidence = 0.55 + (0.15 if agreement else 0) + min(hits, 3) * 0.05
    indicators = keyword_indicators(text)
    objects = [w for words in CATEGORY_KEYWORDS.values() for w in words if w in text.lower()][:6]
    return ComplaintAnalysis(
        extracted_issue=(incident.get("title") or "").strip().rstrip("."),
        suggested_category=suggested,
        main_problem=CATEGORIES.get(suggested, "Other"),
        relevant_objects=objects,
        visual_observations=[],
        visible_damage_level=_damage_level(text),
        safety_indicators=indicators,
        obstruction_reported=bool(re.search(r"\bblock|\bobstruct|\bstuck\b", text, re.I)),
        near_sensitive_facility=mentions_sensitive_facility(text),
        location_details=incident.get("address"),
        affected_people=int(people_match.group(1)) if people_match else None,
        missing_information=missing,
        confidence=round(min(confidence, 0.85), 2),
        uncertainty_explanation=(
            f"{source_note} Derived from keywords in the citizen's text only; the photograph was NOT analysed. "
            + ("Keyword category agrees with the submitted category." if agreement
               else f"Keyword analysis suggests '{kw_cat}' while the citizen selected '{submitted}'.")),
        image_analyzed=False,
    )
