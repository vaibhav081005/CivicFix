"""Deterministic helpers: Haversine distance and explainable text similarity."""
from __future__ import annotations

import math
import re

EARTH_RADIUS_M = 6_371_008.8

_STOPWORDS = {
    "a", "an", "the", "and", "or", "of", "to", "in", "on", "at", "for", "is", "are", "was", "were", "be",
    "been", "it", "its", "this", "that", "there", "here", "with", "near", "by", "from", "as", "has", "have",
    "had", "very", "so", "but", "not", "no", "we", "i", "my", "our", "you", "they", "them", "their", "please",
    "also", "into", "over", "about", "since", "for", "days", "day", "since", "which", "who", "can", "will",
}


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in metres between two WGS84 coordinates."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(a))


def _stem(token: str) -> str:
    for suffix in ("ing", "ed", "es", "s"):
        if len(token) > 4 and token.endswith(suffix):
            return token[: -len(suffix)]
    return token


def tokenize(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    return {_stem(w) for w in words if w not in _STOPWORDS and len(w) > 2}


def _trigrams(tokens: set[str]) -> set[str]:
    joined = " ".join(sorted(tokens))
    return {joined[i:i + 3] for i in range(max(len(joined) - 2, 0))}


def text_similarity(a: str, b: str) -> float:
    """0..1 similarity = 0.6 * token Jaccard + 0.4 * character-trigram Dice.

    Token Jaccard captures shared keywords ("pothole", "signal"); trigram Dice
    tolerates spelling variants ("pot hole" / "pothole").
    """
    ta, tb = tokenize(a), tokenize(b)
    if not ta or not tb:
        return 0.0
    jaccard = len(ta & tb) / len(ta | tb)
    ga, gb = _trigrams(ta), _trigrams(tb)
    dice = (2 * len(ga & gb) / (len(ga) + len(gb))) if ga and gb else 0.0
    return round(0.6 * jaccard + 0.4 * dice, 4)
