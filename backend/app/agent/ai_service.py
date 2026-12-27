"""Gemini integration (Google Gen AI SDK, `google-genai`).

* API key and model come from the environment — nothing is hardcoded.
* Request timeouts, bounded retries for rate limits / transient errors.
* Structured JSON output validated with Pydantic.
* Function calling is driven manually by the orchestrator (automatic
  function calling disabled) so every tool call goes through the backend
  allow-list and argument validation.
"""
from __future__ import annotations

import json
import logging
import time
from typing import Any

from app.agent.analysis import ComplaintAnalysis
from app.core.config import Settings

logger = logging.getLogger("civicfix.ai")


class AIError(Exception):
    """Base AI failure (safe message, no secrets)."""

    def __init__(self, message: str, kind: str = "ai_error") -> None:
        super().__init__(message)
        self.kind = kind


class AINotConfigured(AIError):
    def __init__(self) -> None:
        super().__init__("Gemini is not configured (GEMINI_API_KEY / GEMINI_MODEL missing).", "not_configured")


ANALYSIS_PROMPT = """You are assisting a civic-issue triage system (hackathon prototype, not an official authority).
Analyse the citizen complaint below{image_clause}. Report ONLY what is supported by the text or clearly
visible in the photograph. If something is uncertain, say so in `uncertainty_explanation` and lower `confidence`.
Never invent addresses, people counts or facilities.

Allowed `suggested_category` values: {categories}
Allowed `safety_indicators` values: {indicators}
`visible_damage_level`: none | minor | moderate | severe | unknown (use unknown if there is no usable image).
`near_sensitive_facility`: true only if the text or image explicitly shows a school, hospital, clinic, bus stop,
railway station or market adjacent to the issue.

Citizen-submitted facts (unverified):
- Title: {title}
- Category chosen by citizen: {category}
- Description: {description}
- Address: {address}
- Additional information: {additional}
"""


def _is_retryable(exc: Exception) -> tuple[bool, str]:
    code = getattr(exc, "code", None)
    name = type(exc).__name__.lower()
    if code == 429:
        return True, "rate_limited"
    if isinstance(code, int) and code >= 500:
        return True, "server_error"
    if "timeout" in name or "timeout" in str(exc).lower():
        return True, "timeout"
    if code in (400, 401, 403, 404):
        return False, {400: "bad_request", 401: "auth_failed", 403: "auth_failed", 404: "model_not_found"}[code]
    return False, "ai_error"


class GeminiService:
    def __init__(self, settings: Settings) -> None:
        if not settings.gemini_configured:
            raise AINotConfigured()
        from google import genai
        from google.genai import types

        self.types = types
        self.model = settings.gemini_model.strip()
        self.max_retries = max(0, settings.gemini_max_retries)
        self.client = genai.Client(
            api_key=settings.gemini_api_key.strip(),
            http_options=types.HttpOptions(timeout=int(settings.gemini_timeout_seconds * 1000)),
        )

    # ------------------------------------------------------------------
    def _call(self, **kwargs) -> Any:
        delay = 2.0
        for attempt in range(self.max_retries + 1):
            try:
                return self.client.models.generate_content(model=self.model, **kwargs)
            except Exception as exc:  # google.genai.errors.APIError, httpx timeouts …
                retry, kind = _is_retryable(exc)
                logger.warning("Gemini call failed (attempt %s, %s)", attempt + 1, kind)
                if not retry or attempt == self.max_retries:
                    messages = {
                        "rate_limited": "Gemini rate limit reached. Please retry shortly.",
                        "timeout": "Gemini request timed out.",
                        "auth_failed": "Gemini rejected the API key.",
                        "model_not_found": f"Gemini model '{self.model}' was not found. Check GEMINI_MODEL.",
                        "server_error": "Gemini service error.",
                        "bad_request": "Gemini rejected the request.",
                    }
                    raise AIError(messages.get(kind, "Gemini request failed."), kind) from exc
                time.sleep(delay)
                delay *= 2
        raise AIError("Gemini request failed.")  # pragma: no cover

    # ------------------------------------------------------------------
    def analyze_complaint(self, incident: dict, image: tuple[bytes, str] | None) -> ComplaintAnalysis:
        from app.agent.severity import SAFETY_INDICATORS
        from app.core.constants import CATEGORIES

        t = self.types
        prompt = ANALYSIS_PROMPT.format(
            image_clause=" and the attached photograph" if image else " (no photograph supplied)",
            categories=", ".join(CATEGORIES), indicators=", ".join(SAFETY_INDICATORS),
            title=incident.get("title"), category=incident.get("category"),
            description=incident.get("description"), address=incident.get("address") or "not provided",
            additional=incident.get("additional_info") or "none",
        )
        parts = []
        if image:
            parts.append(t.Part.from_bytes(data=image[0], mime_type=image[1]))
        parts.append(t.Part.from_text(text=prompt))
        resp = self._call(
            contents=[t.Content(role="user", parts=parts)],
            config=t.GenerateContentConfig(
                temperature=0.2,
                response_mime_type="application/json",
                response_schema=ComplaintAnalysis,
            ),
        )
        try:
            parsed = getattr(resp, "parsed", None)
            if isinstance(parsed, ComplaintAnalysis):
                result = parsed
            else:
                result = ComplaintAnalysis.model_validate(json.loads(resp.text or ""))
        except Exception as exc:
            raise AIError("Gemini returned an invalid analysis JSON response.", "invalid_json") from exc
        result.image_analyzed = bool(image)
        return result

    # ------------------------------------------------------------------
    def agent_step(self, contents: list, declarations: list[dict], system_instruction: str) -> Any:
        t = self.types
        tools = [t.Tool(function_declarations=[
            t.FunctionDeclaration(name=d["name"], description=d["description"],
                                  parameters_json_schema=d["parameters"]) for d in declarations])]
        return self._call(
            contents=contents,
            config=t.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.1,
                tools=tools,
                automatic_function_calling=t.AutomaticFunctionCallingConfig(disable=True),
            ),
        )
