"""CivicFix AI multi-step investigation orchestrator.

Supports two modes:
- ``demo``: deterministic sequential execution of all allowlisted backend tools,
  clearly labelled as simulated demo output.
- ``gemini``: genuine Gemini manual function-calling loop (automatic function
  calling disabled) using ``google-genai``. If Gemini fails mid-run or is
  unavailable, the orchestrator gracefully falls back to completing any
  remaining deterministic backend tools and marks the run accordingly.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from app.agent.ai_service import AIError, GeminiService
from app.agent.tools import (
    GEMINI_TOOL_DECLARATIONS,
    AgentContext,
    execute_tool,
)
from app.core.config import Settings
from app.core.errors import ConflictError, NotFoundError
from app.db.storage import ImageStorage
from app.db.store import Store, utcnow_iso
from app.services.domain import change_incident_status, notify_admins

logger = logging.getLogger("civicfix.agent.orchestrator")

SYSTEM_INSTRUCTION = """You are the CivicFix AI Operations Agent (hackathon prototype, NOT an official municipal authority).
Investigate the civic complaint step by step using the provided tools in this order:
1. get_incident_details
2. analyze_complaint
3. find_similar_complaints
4. assess_severity
5. recommend_department
6. find_available_team
7. create_work_order (always pending human approval — never claim it is approved)
8. update_incident_status with status="awaiting_approval"

After calling all tools, write a concise 2-3 sentence summary distinguishing citizen-submitted facts
from AI observations and backend calculations. Mention any uncertainty or potential duplicates."""


def _clear_stale_runs(store: Store, incident_id: str, stale_minutes: int) -> None:
    running = store.select("agent_runs", eq={"incident_id": incident_id, "status": "running"}, order="started_at")
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=stale_minutes)
    for run in running:
        started = run.get("started_at")
        try:
            dt = datetime.fromisoformat(str(started).replace("Z", "+00:00"))
        except Exception:
            dt = cutoff - timedelta(seconds=1)
        if dt < cutoff:
            store.update("agent_runs", run["id"], {
                "status": "failed",
                "error_message": "Previous run timed out and was marked failed automatically.",
                "finished_at": utcnow_iso(),
            })


def _run_demo_pipeline(ctx: AgentContext) -> None:
    execute_tool(ctx, "get_incident_details")
    execute_tool(ctx, "analyze_complaint")
    execute_tool(ctx, "find_similar_complaints")
    execute_tool(ctx, "assess_severity")
    execute_tool(ctx, "recommend_department")
    execute_tool(ctx, "find_available_team")
    execute_tool(ctx, "create_work_order")
    # Update status to awaiting_approval if allowed
    inc = ctx.store.get("incidents", ctx.incident_id)
    if inc and inc["status"] == "investigating":
        execute_tool(ctx, "update_incident_status", {
            "status": "awaiting_approval",
            "message": "AI investigation finished (demo mode). Proposed work order awaits administrator review.",
        })


def _run_gemini_loop(ctx: AgentContext) -> str | None:
    assert ctx.gemini is not None
    t = ctx.gemini.types
    contents = [
        t.Content(
            role="user",
            parts=[t.Part.from_text(text=f"Please investigate civic complaint ID '{ctx.incident_id}'.")],
        )
    ]
    called: set[str] = set()
    final_text: str | None = None

    for _ in range(ctx.settings.agent_max_steps):
        resp = ctx.gemini.agent_step(contents, GEMINI_TOOL_DECLARATIONS, SYSTEM_INSTRUCTION)
        fcs = getattr(resp, "function_calls", None) or []
        if not fcs:
            final_text = (getattr(resp, "text", None) or "").strip() or None
            break
        # Append model's candidate content (preserves thought signatures & call metadata)
        candidates = getattr(resp, "candidates", None) or []
        if candidates and getattr(candidates[0], "content", None):
            contents.append(candidates[0].content)
        response_parts = []
        for fc in fcs:
            name = fc.name
            args = dict(fc.args) if getattr(fc, "args", None) else {}
            result = execute_tool(ctx, name, args)
            called.add(name)
            response_parts.append(
                t.Part.from_function_response(
                    name=name,
                    response={"result": result},
                    id=getattr(fc, "id", None),
                )
            )
        contents.append(t.Content(role="user", parts=response_parts))

    # Guarantee all required deterministic steps ran even if the model stopped early
    for required in (
        "get_incident_details",
        "analyze_complaint",
        "find_similar_complaints",
        "assess_severity",
        "recommend_department",
        "find_available_team",
        "create_work_order",
    ):
        if required not in called:
            execute_tool(ctx, required)

    inc = ctx.store.get("incidents", ctx.incident_id)
    if inc and inc["status"] == "investigating":
        execute_tool(ctx, "update_incident_status", {
            "status": "awaiting_approval",
            "message": "AI investigation finished (Gemini mode). Proposed work order awaits administrator review.",
        })
    return final_text


def run_investigation(
    *,
    store: Store,
    storage: ImageStorage,
    settings: Settings,
    incident_id: str,
    requested_mode: str | None = None,
) -> dict:
    """Execute a full investigation run for `incident_id` and persist results."""
    inc = store.get("incidents", incident_id)
    if not inc:
        raise NotFoundError("Incident not found.")

    _clear_stale_runs(store, incident_id, settings.agent_run_stale_minutes)

    mode = requested_mode if requested_mode in ("demo", "gemini") else settings.effective_ai_mode
    if mode == "gemini" and not settings.gemini_configured:
        mode = "demo"

    gemini_service: GeminiService | None = None
    model_name: str | None = None
    if mode == "gemini":
        try:
            gemini_service = GeminiService(settings)
            model_name = settings.gemini_model.strip()
        except AIError:
            mode = "demo"

    try:
        run = store.insert("agent_runs", {
            "incident_id": incident_id,
            "mode": mode,
            "model": model_name,
            "status": "running",
            "result": {},
            "started_at": utcnow_iso(),
        })
    except ConflictError as exc:
        raise ConflictError("An investigation is already running for this complaint.",
                            code="investigation_running") from exc

    # Move incident to investigating if transition is permitted
    if inc["status"] in ("submitted", "awaiting_approval"):
        try:
            inc = change_incident_status(
                store, inc, "investigating", actor_type="agent",
                message=f"AI investigation started ({'Gemini' if mode == 'gemini' else 'Demo'} mode).",
                notify=False,
            )
        except Exception:
            pass

    ctx = AgentContext(
        store=store,
        storage=storage,
        settings=settings,
        incident_id=incident_id,
        run_id=run["id"],
        mode=mode,
        gemini=gemini_service,
    )

    final_summary: str | None = None
    run_status = "completed"
    error_message: str | None = None

    try:
        if mode == "gemini":
            try:
                final_summary = _run_gemini_loop(ctx)
            except AIError as exc:
                ctx.fallback_used = True
                ctx.fallback_reason = str(exc)
                logger.warning("Gemini orchestrator fell back to demo tools: %s", exc)
                # Run any deterministic steps that didn't complete
                if ctx.analysis is None:
                    execute_tool(ctx, "analyze_complaint")
                if not ctx.duplicates:
                    execute_tool(ctx, "find_similar_complaints")
                if ctx.severity_result is None:
                    execute_tool(ctx, "assess_severity")
                if ctx.department_result is None:
                    execute_tool(ctx, "recommend_department")
                if not ctx.team_result:
                    execute_tool(ctx, "find_available_team")
                if ctx.work_order is None:
                    execute_tool(ctx, "create_work_order")
                cur = store.get("incidents", incident_id)
                if cur and cur["status"] == "investigating":
                    execute_tool(ctx, "update_incident_status", {
                        "status": "awaiting_approval",
                        "message": "AI investigation finished using deterministic fallback. Awaiting admin approval.",
                    })
                run_status = "partial"
        else:
            _run_demo_pipeline(ctx)

        if ctx.tool_errors and run_status == "completed":
            run_status = "partial"
            error_message = f"{len(ctx.tool_errors)} tool step(s) reported errors."

    except Exception as exc:
        logger.exception("Investigation run failed unexpectedly: %s", type(exc).__name__)
        run_status = "failed"
        error_message = "Investigation stopped due to an unexpected backend error."
        notify_admins(store, "AI investigation failed",
                      f"Investigation for “{inc['title']}” failed. Manual review or retry required.", incident_id)

    # Compose summary
    analysis = ctx.analysis
    sev = (ctx.severity_result or {}).get("severity")
    dept_name = (ctx.department_result or {}).get("department_name")
    dept_id = (ctx.department_result or {}).get("department_id")
    if not final_summary:
        parts = []
        if analysis:
            prefix = "[DEMO] " if (mode == "demo" or ctx.fallback_used) else ""
            parts.append(f"{prefix}{analysis.extracted_issue or inc['title']}.")
        if sev:
            parts.append(f"Recommended priority: {sev.upper()}.")
        if ctx.duplicates:
            parts.append(f"{len(ctx.duplicates)} potential duplicate(s) flagged for review.")
        if dept_name:
            parts.append(f"Suggested department: {dept_name} (simulated).")
        if ctx.work_order:
            parts.append("Proposed work order created and awaiting administrator approval.")
        final_summary = " ".join(parts)

    # Persist findings onto incident (preserving citizen-submitted fields)
    patch: dict = {
        "ai_summary": final_summary[:2000],
        "ai_mode": "demo" if ctx.fallback_used else mode,
    }
    if analysis:
        patch["ai_confidence"] = round(float(analysis.confidence), 3)
    if sev:
        patch["severity"] = sev
    if dept_id:
        patch["department_id"] = dept_id
    store.update("incidents", incident_id, patch)

    if sev == "critical":
        notify_admins(store, "Critical civic issue flagged",
                      f"“{inc['title']}” was scored CRITICAL by CivicFix AI. Prompt review recommended.", incident_id)

    result_payload = {
        "mode": mode,
        "effective_mode": "demo" if ctx.fallback_used else mode,
        "model": model_name,
        "fallback_used": ctx.fallback_used,
        "fallback_reason": ctx.fallback_reason,
        "summary": final_summary,
        "analysis": analysis.model_dump() if analysis else None,
        "severity": ctx.severity_result,
        "department": ctx.department_result,
        "teams": ctx.team_result[:5],
        "duplicates_found": len(ctx.duplicates),
        "work_order_id": ctx.work_order["id"] if ctx.work_order else None,
        "tool_errors": ctx.tool_errors,
    }

    updated_run = store.update("agent_runs", run["id"], {
        "status": run_status,
        "result": result_payload,
        "error_message": error_message,
        "finished_at": utcnow_iso(),
    })
    return updated_run or run
