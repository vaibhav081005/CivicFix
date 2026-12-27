"""Backend unit and end-to-end API tests for CivicFix AI."""
from __future__ import annotations

import pytest

from app.agent.duplicates import DuplicateConfig, find_duplicates
from app.agent.routing import rank_teams, recommend_department
from app.agent.severity import assess_severity
from app.agent.tools import AgentContext, execute_tool
from app.core.config import Settings
from conftest import ADMIN_1, CITIZEN_1, CITIZEN_2, make_png_bytes


# ---------------------------------------------------------------------------
# Health & configuration
# ---------------------------------------------------------------------------
def test_health_check_and_missing_gemini_fallback(env):
    r = env["client"].get("/health")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"
    assert data["effective_ai_mode"] == "demo"
    assert data["gemini_configured"] is False

    # Even if AI_MODE=gemini without a key, effective_ai_mode falls back to demo
    s = Settings(ai_mode="gemini", gemini_api_key="", gemini_model="", data_backend="memory")
    assert s.effective_ai_mode == "demo"
    assert any("GEMINI_API_KEY" in issue for issue in s.config_issues())


# ---------------------------------------------------------------------------
# Pure deterministic domain engines
# ---------------------------------------------------------------------------
def test_duplicate_detection_respects_radius_and_scores():
    cfg = DuplicateConfig(radius_m=300, threshold=0.55, likely_threshold=0.75, window_days=30)
    new_inc = {
        "id": "inc-new",
        "title": "Deep pothole near Karve Road signal",
        "description": "Large pothole in the left lane near the signal causing two-wheelers to swerve.",
        "category": "road_damage",
        "latitude": 18.50725,
        "longitude": 73.80795,
    }
    close_same = {
        "id": "inc-close",
        "title": "Big pothole near Karve Road signal",
        "description": "Deep pothole on Karve Road left lane near the signal, two-wheelers swerving.",
        "category": "road_damage",
        "latitude": 18.50720,
        "longitude": 73.80790,
        "status": "submitted",
    }
    far_same = {
        **close_same,
        "id": "inc-far",
        "latitude": 18.55900,
        "longitude": 73.78680,
    }
    matches = find_duplicates(new_inc, [close_same, far_same], cfg)
    assert len(matches) == 1
    assert matches[0]["matched_incident_id"] == "inc-close"
    assert matches[0]["distance_meters"] < 20
    assert matches[0]["similarity_score"] >= 0.75
    assert matches[0]["recommendation"] == "likely_duplicate"


def test_severity_scoring_and_hazard_floor():
    low = assess_severity(category="other", description="Minor fading paint on a park bench.")
    assert low["severity"] == "low"

    elec = assess_severity(
        category="broken_streetlight",
        description="Exposed wire on pole.",
    )
    assert elec["severity"] == "high"
    assert elec["floor_applied"] is not None

    critical = assess_severity(
        category="broken_streetlight",
        description="Live exposed wire hanging near bus stop and a pedestrian was injured yesterday.",
    )
    assert critical["severity"] == "critical"


def test_department_recommendation_and_team_ranking(env):
    depts = env["store"].select("departments", order=None)
    rec = recommend_department("road_damage", depts)
    assert rec["department_name"] == "Road Maintenance"

    teams = env["store"].select("teams", order=None)
    ranked = rank_teams(teams, department_id=rec["department_id"], category="road_damage",
                        latitude=18.5072, longitude=73.8079)
    assert len(ranked) == 1  # offline team excluded
    assert ranked[0]["team_name"] == "Road Repair Unit A (Demo)"
    assert ranked[0]["service_area_match"] is True


# ---------------------------------------------------------------------------
# Image validation & uploads
# ---------------------------------------------------------------------------
def test_image_upload_validation(env):
    client = env["client"]
    # Valid PNG
    ok = client.post(
        "/api/v1/incidents/upload-image",
        files={"file": ("pothole.png", make_png_bytes(), "image/png")},
    )
    assert ok.status_code == 200
    assert ok.json()["image_url"].startswith(f"{CITIZEN_1.id}/")

    # Invalid file content
    bad = client.post(
        "/api/v1/incidents/upload-image",
        files={"file": ("evil.png", b"not an image", "image/png")},
    )
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "invalid_image"

    # Oversized file (> 5 MB)
    big = client.post(
        "/api/v1/incidents/upload-image",
        files={"file": ("big.png", b"0" * (5 * 1024 * 1024 + 100), "image/png")},
    )
    assert big.status_code == 422
    assert big.json()["error"]["code"] == "image_too_large"


# ---------------------------------------------------------------------------
# Ownership, validation, and disallowed agent tool logging
# ---------------------------------------------------------------------------
def test_incident_validation_and_ownership(env):
    client = env["client"]
    # Invalid: latitude without longitude
    bad = client.post("/api/v1/incidents", json={
        "title": "Short pothole",
        "description": "Pothole causing traffic problems on main street.",
        "category": "road_damage",
        "latitude": 18.51,
    })
    assert bad.status_code == 422

    # Valid submission by citizen 1
    created = client.post("/api/v1/incidents?auto_investigate=false", json={
        "title": "Deep pothole near Karve Road",
        "description": "Large pothole in the left lane near the signal causing two-wheelers to swerve.",
        "category": "road_damage",
        "latitude": 18.5072,
        "longitude": 73.8079,
        "address": "Karve Road, Kothrud",
        "client_request_id": "req-123",
    })
    assert created.status_code == 201
    inc_id = created.json()["id"]

    # Idempotent double-submit returns the same record
    dup_req = client.post("/api/v1/incidents?auto_investigate=false", json={
        "title": "Deep pothole near Karve Road",
        "description": "Large pothole in the left lane near the signal causing two-wheelers to swerve.",
        "category": "road_damage",
        "latitude": 18.5072,
        "longitude": 73.8079,
        "client_request_id": "req-123",
    })
    assert dup_req.status_code == 201
    assert dup_req.json()["id"] == inc_id

    # Citizen 2 cannot view or investigate Citizen 1's incident
    env["as_user"](CITIZEN_2)
    assert client.get(f"/api/v1/incidents/{inc_id}").status_code == 403
    assert client.post(f"/api/v1/incidents/{inc_id}/investigate").status_code == 403
    assert client.get("/api/v1/incidents").json()["total"] == 0

    # Citizens cannot access admin-only endpoints
    assert client.get(f"/api/v1/incidents/{inc_id}/logs").status_code == 403
    assert client.get(f"/api/v1/incidents/{inc_id}/duplicates").status_code == 403
    assert client.get("/api/v1/work-orders").status_code == 403


def test_disallowed_agent_tool_is_logged_as_error(env):
    store = env["store"]
    inc = store.insert("incidents", {
        "citizen_id": CITIZEN_1.id,
        "title": "Test incident",
        "description": "Testing disallowed tool logging.",
        "category": "other",
        "status": "submitted",
    })
    run = store.insert("agent_runs", {"incident_id": inc["id"], "mode": "demo", "status": "running", "result": {}})
    ctx = AgentContext(
        store=store, storage=env["storage"],
        settings=Settings(data_backend="memory", ai_mode="demo"),
        incident_id=inc["id"], run_id=run["id"], mode="demo",
    )
    res = execute_tool(ctx, "drop_database", {"sql": "DROP TABLE incidents"})
    assert "error" in res
    logs = store.select("agent_logs", eq={"incident_id": inc["id"]})
    assert len(logs) == 1
    assert logs[0]["execution_status"] == "error"
    assert "allowlist" in logs[0]["error_message"]


# ---------------------------------------------------------------------------
# Full end-to-end citizen -> AI agent -> admin -> citizen workflow
# ---------------------------------------------------------------------------
def test_full_end_to_end_workflow(env):
    client = env["client"]
    as_user = env["as_user"]

    # Seed an existing nearby complaint so duplicate detection triggers
    env["store"].insert("incidents", {
        "citizen_id": None,
        "title": "[DEMO] Deep pothole near Karve Road signal",
        "description": "Large pothole in the left lane near the signal causing two-wheelers to swerve.",
        "category": "road_damage",
        "latitude": 18.50720,
        "longitude": 73.80790,
        "address": "Karve Road, Kothrud",
        "status": "submitted",
        "is_demo_data": True,
    })

    # 1. Citizen uploads photo & submits complaint
    as_user(CITIZEN_1)
    up = client.post("/api/v1/incidents/upload-image",
                     files={"file": ("road.png", make_png_bytes(), "image/png")})
    assert up.status_code == 200
    img_path = up.json()["image_url"]

    sub = client.post("/api/v1/incidents?auto_investigate=false", json={
        "title": "Deep pothole near Karve Road signal",
        "description": "Deep pothole in the left lane near the signal; two-wheelers swerve dangerously at night.",
        "category": "road_damage",
        "image_url": img_path,
        "latitude": 18.50725,
        "longitude": 73.80795,
        "address": "Karve Road, Kothrud, Pune",
    })
    assert sub.status_code == 201
    inc_id = sub.json()["id"]

    # 2. Run AI investigation (demo mode)
    inv = client.post(f"/api/v1/incidents/{inc_id}/investigate")
    assert inv.status_code == 200
    run = inv.json()["run"]
    assert run["status"] == "completed"
    assert run["mode"] == "demo"
    wo_id = run["result"]["work_order_id"]
    assert wo_id is not None

    # Citizen cannot approve work order
    assert client.post(f"/api/v1/work-orders/{wo_id}/approve").status_code == 403

    # 3. Admin inspects logs, duplicates, KPIs, and approves work order
    as_user(ADMIN_1)
    logs_resp = client.get(f"/api/v1/incidents/{inc_id}/logs")
    assert logs_resp.status_code == 200
    tool_names = [l["tool_name"] for l in logs_resp.json()["logs"]]
    for expected in (
        "get_incident_details", "analyze_complaint", "find_similar_complaints",
        "assess_severity", "recommend_department", "find_available_team",
        "create_work_order", "update_incident_status",
    ):
        assert expected in tool_names

    dups = client.get(f"/api/v1/incidents/{inc_id}/duplicates").json()["items"]
    assert len(dups) >= 1

    stats = client.get("/api/v1/dashboard/stats").json()
    assert stats["total_complaints"] == 2
    assert stats["pending_approvals"] == 1

    # Approve work order
    approved = client.post(f"/api/v1/work-orders/{wo_id}/approve", json={"note": "Confirmed hazardous pothole."})
    assert approved.status_code == 200
    assert approved.json()["approval_status"] == "approved"
    assert approved.json()["work_status"] == "assigned"

    # Double approval must fail with 409
    assert client.post(f"/api/v1/work-orders/{wo_id}/approve").status_code == 409

    # Invalid work status jump (assigned -> completed directly) must fail
    assert client.patch(f"/api/v1/work-orders/{wo_id}/status",
                        json={"work_status": "completed"}).status_code == 422

    # Valid progression: assigned -> in_progress -> completed with evidence
    prog = client.patch(f"/api/v1/work-orders/{wo_id}/status",
                        json={"work_status": "in_progress", "note": "Team dispatched (demo)."})
    assert prog.status_code == 200
    assert prog.json()["work_status"] == "in_progress"

    ev_img = client.post("/api/v1/incidents/upload-image",
                         files={"file": ("fixed.png", make_png_bytes(), "image/png")}).json()["image_url"]
    done = client.patch(f"/api/v1/work-orders/{wo_id}/status", json={
        "work_status": "completed",
        "completion_notes": "Pothole patched and compacted (demo verification).",
        "completion_image_url": ev_img,
    })
    assert done.status_code == 200
    assert done.json()["work_status"] == "completed"

    # 4. Citizen sees updated status, timeline, resolution evidence, and notifications
    as_user(CITIZEN_1)
    detail = client.get(f"/api/v1/incidents/{inc_id}").json()
    assert detail["incident"]["status"] == "resolved"
    assert len(detail["updates"]) >= 4
    assert detail["work_orders"][0]["completion_image_signed_url"] is not None
    notifs = client.get("/api/v1/notifications").json()
    assert notifs["unread_count"] >= 2


def test_work_order_rejection_requires_reason(env):
    client = env["client"]
    as_user = env["as_user"]
    as_user(CITIZEN_1)
    inc_id = client.post("/api/v1/incidents?auto_investigate=false", json={
        "title": "Minor bench scratch in park",
        "description": "Small paint scratch on a public bench near the park gate.",
        "category": "public_infrastructure",
    }).json()["id"]
    wo_id = client.post(f"/api/v1/incidents/{inc_id}/investigate").json()["run"]["result"]["work_order_id"]

    as_user(ADMIN_1)
    assert client.post(f"/api/v1/work-orders/{wo_id}/reject", json={"rejection_reason": "x"}).status_code == 422
    rej = client.post(f"/api/v1/work-orders/{wo_id}/reject",
                      json={"rejection_reason": "Insufficient details; please submit a clearer photograph."})
    assert rej.status_code == 200
    assert rej.json()["approval_status"] == "rejected"
    assert "Insufficient details" in rej.json()["rejection_reason"]


def test_public_transparency_and_batch_triage_and_sla(env):
    from app.services.sla import compute_sla
    client = env["client"]
    as_user = env["as_user"]

    # Seed two submitted complaints
    as_user(CITIZEN_1)
    client.post("/api/v1/incidents?auto_investigate=false", json={
        "title": "Blocked drain near school",
        "description": "Storm-water drain blocked with plastic causing waterlogging near school gate.",
        "category": "drainage_blockage",
        "latitude": 18.51,
        "longitude": 73.81,
    })

    # Public board exposes aggregate counts and anonymized pins only
    pub = client.get("/api/v1/public/overview")
    assert pub.status_code == 200
    pdata = pub.json()
    assert pdata["stats"]["total_complaints"] == 1
    assert "citizen_id" not in str(pdata["map_points"])
    assert "citizen1@example.com" not in str(pdata)

    # Admin batch triage processes submitted complaints
    as_user(ADMIN_1)
    batch = client.post("/api/v1/agent/investigate-pending?limit=10")
    assert batch.status_code == 200
    assert batch.json()["processed"] == 1

    # SLA computation works for scored open incidents
    inc = env["store"].select("incidents")[0]
    sla = compute_sla(inc)
    assert sla is not None
    assert sla["target_hours"] in (4, 24, 72, 168)


def test_profile_org_and_admin_override_permissions(env):
    client = env["client"]
    as_user = env["as_user"]

    # Citizen profile read & update
    as_user(CITIZEN_1)
    me = client.get("/api/v1/profile/me")
    assert me.status_code == 200
    assert me.json()["role"] == "citizen"
    upd = client.patch("/api/v1/profile/me", json={"full_name": "Asha K."})
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "Asha K."

    # Citizen cannot create departments or teams
    assert client.post("/api/v1/departments", json={"name": "Fake Dept"}).status_code == 403
    assert client.post("/api/v1/teams", json={
        "department_id": env["org"]["departments"]["road"]["id"],
        "team_name": "Fake Team",
    }).status_code == 403

    inc_id = client.post("/api/v1/incidents?auto_investigate=false", json={
        "title": "Water leak on corner",
        "description": "Continuous clean water leaking on pavement near market.",
        "category": "water_leakage",
    }).json()["id"]
    assert client.patch(f"/api/v1/incidents/{inc_id}", json={"severity": "critical"}).status_code == 403

    # Admin can create department, team, and override incident severity + post public note
    as_user(ADMIN_1)
    dept = client.post("/api/v1/departments", json={
        "name": "Parks & Forestry",
        "supported_categories": ["other"],
    })
    assert dept.status_code == 201
    team = client.post("/api/v1/teams", json={
        "department_id": dept.json()["id"],
        "team_name": "Park Squad (Demo)",
        "skills": ["other"],
    })
    assert team.status_code == 201

    ov = client.patch(f"/api/v1/incidents/{inc_id}", json={
        "severity": "high",
        "message": "Scheduled for morning inspection.",
    })
    assert ov.status_code == 200
    assert ov.json()["severity"] == "high"


def test_duplicate_persistence_is_idempotent(env):
    client = env["client"]
    as_user = env["as_user"]
    env["store"].insert("incidents", {
        "citizen_id": None,
        "title": "Pothole near FC Road gate",
        "description": "Deep pothole near FC Road main gate affecting bikes.",
        "category": "road_damage",
        "latitude": 18.53090,
        "longitude": 73.84720,
        "status": "submitted",
        "is_demo_data": True,
    })
    as_user(CITIZEN_1)
    inc_id = client.post("/api/v1/incidents?auto_investigate=false", json={
        "title": "Pothole near FC Road gate",
        "description": "Deep pothole near FC Road main gate affecting bikes.",
        "category": "road_damage",
        "latitude": 18.53092,
        "longitude": 73.84722,
    }).json()["id"]

    # Investigate twice
    assert client.post(f"/api/v1/incidents/{inc_id}/investigate").status_code == 200
    assert client.post(f"/api/v1/incidents/{inc_id}/investigate").status_code == 200

    as_user(ADMIN_1)
    dups = client.get(f"/api/v1/incidents/{inc_id}/duplicates").json()["items"]
    assert len(dups) == 1
