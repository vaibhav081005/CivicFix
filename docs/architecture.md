# CivicFix AI — System Architecture

## Overview

CivicFix AI uses a clean modular monolithic architecture with three tiers:

1. **Frontend (`frontend/`)** — React 19 + TypeScript + Vite + Tailwind CSS + Leaflet/OpenStreetMap + Recharts. Deployed on Vercel.
2. **Backend (`backend/`)** — FastAPI + Pydantic + Uvicorn + Google Gen AI SDK (`google-genai`) + Pillow. Deployed on Render.
3. **Database & Storage (`database/`)** — Supabase PostgreSQL with Row Level Security (RLS), Supabase Auth, and a private `incident-images` Storage bucket.

## AI Civic Operations Agent Flow

Every investigation executes allowlisted backend tools in sequence (driven either by Gemini manual function calling or the deterministic `demo` orchestrator):

1. `get_incident_details` — Loads citizen-submitted facts.
2. `analyze_complaint` — Structured JSON extraction (`ComplaintAnalysis`) via Gemini multimodal vision/text or clearly labelled deterministic text rules.
3. `find_similar_complaints` — Deterministic multi-signal duplicate check:
   - `score = 0.35 * category_match + 0.35 * proximity + 0.30 * text_similarity`
   - Geographic proximity uses Haversine distance within `DUPLICATE_RADIUS_M` (default `300 m`).
   - Time window filter: `DUPLICATE_WINDOW_DAYS` (default `30 days`).
   - Thresholds: `>= 0.55` possible duplicate, `>= 0.75` likely duplicate.
   - Duplicates are **never** auto-merged or deleted.
4. `assess_severity` — Rule-based deterministic scoring (`civicfix-severity-v1`):
   - Category base + safety indicators (capped at 50) + visible damage + obstruction + public exposure + sensitive facility proximity.
   - Bands: `>= 70` critical, `>= 45` high, `>= 25` medium, else low.
   - Floors: `electrical_hazard`, `fire_risk`, `structural_collapse_risk` force at least `high` (or `critical` if `injury_reported`).
5. `recommend_department` — Configurable category-to-department mapping across simulated departments.
6. `find_available_team` — Scores non-offline demo teams by availability (50 available / 15 busy), skill match (25), and Haversine service-area proximity (0–25).
7. `create_work_order` — Inserts a proposed work order strictly in `approval_status = 'pending'`, `work_status = 'pending'`.
8. `update_incident_status` — Moves incident from `investigating` → `awaiting_approval` (agent transitions are restricted to `AGENT_ALLOWED_TRANSITIONS`).
9. `log_agent_action` — Persists redacted input, output, execution status, duration, and errors in `agent_logs`.

## Security Boundaries

- **No secrets in frontend**: `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` stay strictly on the backend.
- **Server-side role check**: User roles (`citizen` vs `admin`) are always read from `public.profiles` on the server, never from user-editable JWT metadata.
- **Human-in-the-loop**: The AI agent cannot approve work orders or mark incidents resolved.
- **State machine enforcement**: All incident and work-order status transitions are validated atomically with optimistic concurrency checks (`expect`).
- **Defence-in-depth RLS**: All exposed tables have PostgreSQL Row Level Security enabled; `anon` has no table grants.
