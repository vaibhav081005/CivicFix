"""Allowlisted backend tools executed by the CivicFix AI agent.

Every tool:
- validates its arguments and incident ownership/state in Python,
- never executes arbitrary SQL or approves a work order,
- records its execution via `log_agent_action` (with secret redaction).
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from typing import Any, Callable

from app.agent.ai_service import AIError, GeminiService
from app.agent.analysis import ComplaintAnalysis, rule_based_analysis
from app.agent.duplicates import DuplicateConfig, find_duplicates
from app.agent.routing import rank_teams, recommend_department
from app.agent.severity import assess_severity as score_severity
from app.core.config import Settings
from app.core.constants import CATEGORIES
from app.core.errors import AppError, ConflictError
from app.db.storage import ImageStorage
from app.db.store import Store
from app.services.domain import change_incident_status, notify_admins

logger = logging.getLogger("civicfix.agent.tools")


# ---------------------------------------------------------------------------
# Tool context shared across one investigation run
# ---------------------------------------------------------------------------
@dataclass
class AgentContext:
    store: Store
    storage: ImageStorage
    settings: Settings
    incident_id: str
    run_id: str
    mode: str  # "demo" | "gemini"
    gemini: GeminiService | None = None
    step_counter: int = 0
    analysis: ComplaintAnalysis | None = None
    duplicates: list[dict] = field(default_factory=list)
    severity_result: dict | None = None
    department_result: dict | None = None
    team_result: list[dict] = field(default_factory=list)
    work_order: dict | None = None
    fallback_used: bool = False
    fallback_reason: str | None = None
    tool_errors: list[dict] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Secret / bloat redaction for agent_logs JSONB payloads
# ---------------------------------------------------------------------------
_SENSITIVE_KEYS = {"api_key", "apikey", "password", "secret", "token", "authorization", "service_role"}


def _safe_json(value: Any, depth: int = 0) -> Any:
    if depth > 5:
        return "<truncated>"
    if isinstance(value, dict):
        out = {}
        for k, v in list(value.items())[:40]:
            if any(s in str(k).lower() for s in _SENSITIVE_KEYS):
                out[k] = "[REDACTED]"
            else:
                out[k] = _safe_json(v, depth + 1)
        return out
    if isinstance(value, list):
        return [_safe_json(v, depth + 1) for v in value[:25]]
    if isinstance(value, bytes):
        return f"<{len(value)} bytes>"
    if isinstance(value, str) and len(value) > 1000:
        return value[:1000] + "…"
    return value


def log_agent_action(
    ctx: AgentContext,
    tool_name: str,
    action: str,
    input_data: dict | None,
    output_data: dict | None,
    execution_status: str,
    *,
    error_message: str | None = None,
    duration_ms: int | None = None,
    step_index: int | None = None,
) -> dict:
    """Tool 9: persist a redacted tool execution log entry."""
    if step_index is None:
        ctx.step_counter += 1
        step_index = ctx.step_counter
    return ctx.store.insert("agent_logs", {
        "incident_id": ctx.incident_id,
        "run_id": ctx.run_id,
        "step_index": step_index,
        "tool_name": tool_name,
        "action": action,
        "input_data": _safe_json(input_data or {}),
        "output_data": _safe_json(output_data or {}),
        "execution_status": execution_status,
        "error_message": (error_message or "")[:500] or None,
        "duration_ms": duration_ms,
    })


# ---------------------------------------------------------------------------
# Tool implementations (1..8)
# ---------------------------------------------------------------------------
def _load_image(ctx: AgentContext, incident: dict) -> tuple[bytes, str] | None:
    path = incident.get("image_url")
    if not path:
        return None
    try:
        data = ctx.storage.download(path)
        ext = path.rsplit(".", 1)[-1].lower()
        mime = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(
            ext, "image/jpeg")
        return data, mime
    except Exception as exc:
        logger.warning("Could not download incident image for analysis: %s", type(exc).__name__)
        return None


def tool_get_incident_details(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    return {
        "id": inc["id"],
        "title": inc["title"],
        "description": inc["description"],
        "category": inc["category"],
        "address": inc.get("address"),
        "latitude": inc.get("latitude"),
        "longitude": inc.get("longitude"),
        "additional_info": inc.get("additional_info"),
        "has_image": bool(inc.get("image_url")),
        "status": inc["status"],
        "severity": inc.get("severity"),
        "created_at": inc.get("created_at"),
    }


def tool_analyze_complaint(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    image = _load_image(ctx, inc) if ctx.mode == "gemini" else None

    if ctx.mode == "gemini" and ctx.gemini is not None:
        try:
            analysis = ctx.gemini.analyze_complaint(inc, image)
        except AIError as exc:
            ctx.fallback_used = True
            ctx.fallback_reason = str(exc)
            analysis = rule_based_analysis(
                inc,
                source_note=f"SIMULATED FALLBACK ({exc.kind}): live Gemini analysis failed, so deterministic text rules were used.",
            )
    else:
        analysis = rule_based_analysis(
            inc,
            source_note="SIMULATED DEMO ANALYSIS: generated deterministically because AI_MODE is set to demo.",
        )

    ctx.analysis = analysis
    return analysis.model_dump()


def tool_find_similar_complaints(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    candidates = ctx.store.select("incidents", order="created_at", desc=True, limit=500)
    cfg = DuplicateConfig(
        radius_m=ctx.settings.duplicate_radius_m,
        threshold=ctx.settings.duplicate_threshold,
        likely_threshold=ctx.settings.duplicate_likely_threshold,
        window_days=ctx.settings.duplicate_window_days,
    )
    matches = find_duplicates(inc, candidates, cfg)
    ctx.duplicates = matches
    saved = 0
    for m in matches:
        existing = ctx.store.select(
            "duplicate_matches",
            eq={"incident_id": ctx.incident_id, "matched_incident_id": m["matched_incident_id"]},
            order=None, limit=1,
        )
        if existing:
            continue
        try:
            ctx.store.insert("duplicate_matches", {
                "incident_id": ctx.incident_id,
                "matched_incident_id": m["matched_incident_id"],
                "similarity_score": m["similarity_score"],
                "distance_meters": m["distance_meters"],
                "match_reason": m["match_reason"],
                "recommendation": m["recommendation"],
                "review_status": "pending",
            })
            saved += 1
        except ConflictError:
            pass
    return {
        "candidates_checked": max(len(candidates) - 1, 0),
        "radius_meters": cfg.radius_m,
        "window_days": cfg.window_days,
        "threshold": cfg.threshold,
        "match_count": len(matches),
        "new_matches_saved": saved,
        "matches": matches,
    }


def tool_assess_severity(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    analysis = ctx.analysis
    category = args.get("category") or (analysis.suggested_category if analysis else inc["category"])
    if category not in CATEGORIES:
        category = inc["category"]
    indicators = args.get("safety_indicators")
    if indicators is None and analysis is not None:
        indicators = analysis.safety_indicators
    res = score_severity(
        category=category,
        safety_indicators=indicators,
        description=f"{inc.get('title', '')}. {inc.get('description', '')}. {inc.get('additional_info') or ''}",
        affected_people=args.get("affected_people", analysis.affected_people if analysis else None),
        visible_damage=args.get("visible_damage", analysis.visible_damage_level if analysis else None),
        obstruction=args.get("obstruction", analysis.obstruction_reported if analysis else None),
        near_sensitive_facility=args.get(
            "near_sensitive_facility",
            analysis.near_sensitive_facility if analysis else None,
        ),
    )
    ctx.severity_result = res
    return res


def tool_recommend_department(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    category = args.get("category") or (ctx.analysis.suggested_category if ctx.analysis else inc["category"])
    if category not in CATEGORIES:
        category = inc["category"]
    depts = ctx.store.select("departments", eq={"is_active": True}, order="name", desc=False, limit=100)
    res = recommend_department(category, depts)
    ctx.department_result = res
    return res


def tool_find_available_team(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    dept_id = args.get("department_id") or (ctx.department_result or {}).get("department_id")
    if not dept_id:
        return {"department_id": None, "teams": [], "selected_team": None,
                "note": "No department resolved; cannot search teams."}
    category = args.get("category") or (ctx.analysis.suggested_category if ctx.analysis else inc["category"])
    teams = ctx.store.select("teams", eq={"department_id": dept_id}, order="team_name", desc=False, limit=100)
    ranked = rank_teams(
        teams,
        department_id=dept_id,
        category=category,
        latitude=inc.get("latitude"),
        longitude=inc.get("longitude"),
    )
    ctx.team_result = ranked
    available = [t for t in ranked if t["availability"] == "available"]
    selected = available[0] if available else (ranked[0] if ranked else None)
    return {
        "department_id": dept_id,
        "matching_team_count": len(ranked),
        "available_count": len(available),
        "selected_team": selected,
        "teams": ranked[:5],
        "note": (
            "All teams are clearly marked demonstration records; no real municipal team has accepted a task."
            if ranked else "No available or busy demonstration teams found for this department."
        ),
    }


def tool_create_work_order(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    if inc["status"] in ("resolved", "rejected"):
        return {"created": False, "reason": f"Incident is already '{inc['status']}'. No work order created."}

    existing_open = ctx.store.select("work_orders", eq={"incident_id": ctx.incident_id}, order="created_at", desc=True)
    for wo in existing_open:
        if wo.get("approval_status") in ("pending", "approved") and wo.get("work_status") not in ("completed", "cancelled"):
            ctx.work_order = wo
            return {"created": False, "work_order_id": wo["id"],
                    "approval_status": wo["approval_status"],
                    "reason": "An open work order already exists for this incident."}

    dept_id = args.get("department_id") or (ctx.department_result or {}).get("department_id")
    if dept_id and not ctx.store.get("departments", dept_id):
        dept_id = None
    team_id = args.get("team_id")
    if team_id is None and ctx.team_result:
        avail = [t for t in ctx.team_result if t["availability"] == "available"]
        team_id = avail[0]["team_id"] if avail else ctx.team_result[0]["team_id"]
    if team_id and not ctx.store.get("teams", team_id):
        team_id = None

    priority = args.get("priority") or (ctx.severity_result or {}).get("severity") or "medium"
    if priority not in ("low", "medium", "high", "critical"):
        priority = "medium"

    task_desc = (args.get("task_description") or "").strip()
    if len(task_desc) < 10:
        cat_label = CATEGORIES.get(inc["category"], inc["category"])
        addr = inc.get("address") or "location from report"
        dup_note = (f" Note: {len(ctx.duplicates)} potential duplicate(s) flagged for administrator review."
                    if ctx.duplicates else "")
        task_desc = (f"Inspect and address reported {cat_label.lower()} at {addr}. "
                     f"Summary: {inc['title']}.{dup_note} "
                     f"(Proposed by CivicFix AI — pending administrator approval.)")

    # HARD SAFETY RULE: agent can ONLY create work orders in pending/pending state.
    wo = ctx.store.insert("work_orders", {
        "incident_id": ctx.incident_id,
        "department_id": dept_id,
        "team_id": team_id,
        "task_description": task_desc[:4000],
        "priority": priority,
        "approval_status": "pending",
        "work_status": "pending",
        "created_by_agent": True,
    })
    ctx.work_order = wo
    notify_admins(
        ctx.store,
        "Work order awaiting approval",
        f"AI prepared a {priority.upper()} work order for “{inc['title']}”. Human review required.",
        ctx.incident_id,
    )
    return {
        "created": True,
        "work_order_id": wo["id"],
        "department_id": dept_id,
        "team_id": team_id,
        "priority": priority,
        "approval_status": "pending",
        "work_status": "pending",
    }


def tool_update_incident_status(ctx: AgentContext, args: dict) -> dict:
    inc = ctx.store.get("incidents", ctx.incident_id)
    if not inc:
        raise AppError("Incident not found.", code="not_found", status_code=404)
    new_status = args.get("status", "")
    message = args.get("message")
    updated = change_incident_status(ctx.store, inc, new_status, actor_type="agent", message=message)
    return {"incident_id": updated["id"], "old_status": inc["status"], "new_status": updated["status"]}


# ---------------------------------------------------------------------------
# Registry + JSON Schema declarations for Gemini function calling
# ---------------------------------------------------------------------------
ToolFn = Callable[[AgentContext, dict], dict]

TOOL_REGISTRY: dict[str, ToolFn] = {
    "get_incident_details": tool_get_incident_details,
    "analyze_complaint": tool_analyze_complaint,
    "find_similar_complaints": tool_find_similar_complaints,
    "assess_severity": tool_assess_severity,
    "recommend_department": tool_recommend_department,
    "find_available_team": tool_find_available_team,
    "create_work_order": tool_create_work_order,
    "update_incident_status": tool_update_incident_status,
}

TOOL_LABELS: dict[str, str] = {
    "get_incident_details": "Reading complaint details",
    "analyze_complaint": "Analyzing complaint & image",
    "find_similar_complaints": "Searching nearby complaints for duplicates",
    "assess_severity": "Calculating severity recommendation",
    "recommend_department": "Identifying suitable department",
    "find_available_team": "Finding available demonstration team",
    "create_work_order": "Preparing proposed work order",
    "update_incident_status": "Updating complaint status",
}

GEMINI_TOOL_DECLARATIONS: list[dict] = [
    {
        "name": "get_incident_details",
        "description": "Retrieve the current civic complaint details for investigation.",
        "parameters": {"type": "object", "properties": {}},
    },
    {
        "name": "analyze_complaint",
        "description": "Analyze the complaint text and optional uploaded photograph to extract issue category, safety indicators, visible damage, and uncertainty.",
        "parameters": {"type": "object", "properties": {}},
    },
    {
        "name": "find_similar_complaints",
        "description": "Search nearby existing complaints using category, Haversine distance, description similarity, and time window to flag potential duplicates for human review.",
        "parameters": {"type": "object", "properties": {}},
    },
    {
        "name": "assess_severity",
        "description": "Run the deterministic backend severity scoring engine to recommend low, medium, high, or critical priority.",
        "parameters": {
            "type": "object",
            "properties": {
                "category": {"type": "string", "description": "Suggested issue category key."},
                "safety_indicators": {"type": "array", "items": {"type": "string"}},
                "affected_people": {"type": "integer"},
                "visible_damage": {"type": "string", "enum": ["none", "minor", "moderate", "severe", "unknown"]},
                "obstruction": {"type": "boolean"},
                "near_sensitive_facility": {"type": "boolean"},
            },
        },
    },
    {
        "name": "recommend_department",
        "description": "Recommend a simulated municipal department for the complaint category.",
        "parameters": {
            "type": "object",
            "properties": {"category": {"type": "string"}},
        },
    },
    {
        "name": "find_available_team",
        "description": "Find suitable available demonstration field teams for the recommended department.",
        "parameters": {
            "type": "object",
            "properties": {
                "department_id": {"type": "string"},
                "category": {"type": "string"},
            },
        },
    },
    {
        "name": "create_work_order",
        "description": "Create a proposed work order in pending administrator approval state. Never approves it.",
        "parameters": {
            "type": "object",
            "properties": {
                "department_id": {"type": "string"},
                "team_id": {"type": "string"},
                "task_description": {"type": "string"},
                "priority": {"type": "string", "enum": ["low", "medium", "high", "critical"]},
            },
        },
    },
    {
        "name": "update_incident_status",
        "description": "Update incident status to an agent-permitted state (e.g. awaiting_approval).",
        "parameters": {
            "type": "object",
            "properties": {
                "status": {"type": "string", "enum": ["awaiting_approval", "submitted"]},
                "message": {"type": "string"},
            },
            "required": ["status"],
        },
    },
]


def execute_tool(ctx: AgentContext, tool_name: str, args: dict | None = None, *, label: str | None = None) -> dict:
    """Invoke an allowlisted tool, time it, and log both success and failure."""
    args = args or {}
    action = label or TOOL_LABELS.get(tool_name, tool_name)
    fn = TOOL_REGISTRY.get(tool_name)
    if fn is None:
        err = f"Tool '{tool_name}' is not in the allowlist."
        log_agent_action(ctx, tool_name, action, args, {}, "error", error_message=err)
        ctx.tool_errors.append({"tool": tool_name, "error": err})
        return {"error": err}

    t0 = time.perf_counter()
    try:
        output = fn(ctx, args)
        ms = int((time.perf_counter() - t0) * 1000)
        log_agent_action(ctx, tool_name, action, args, output, "success", duration_ms=ms)
        return output
    except Exception as exc:
        ms = int((time.perf_counter() - t0) * 1000)
        msg = str(exc) if isinstance(exc, (AppError, AIError)) else f"{type(exc).__name__}: tool execution failed."
        logger.warning("Tool %s failed for incident %s: %s", tool_name, ctx.incident_id, msg)
        log_agent_action(ctx, tool_name, action, args, {}, "error", error_message=msg, duration_ms=ms)
        ctx.tool_errors.append({"tool": tool_name, "error": msg})
        return {"error": msg}
