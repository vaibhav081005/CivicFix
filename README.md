# CivicFix AI

**AI-Powered Smart Civic Issue Investigation and Resolution Coordination Platform**

> **Prototype Disclaimer:** CivicFix AI is a hackathon demonstration application. It is **not** affiliated with Pune Municipal Corporation or any official government authority. All departments, field teams, seeded incidents, and SLA targets are clearly labelled simulated records.

---

## 1. Overview & Problem Statement

Urban civic complaints — potholes, overflowing garbage, water leaks, blocked drains, broken streetlights, and unsafe pedestrian footpaths — arrive across fragmented channels. They are often duplicated, poorly prioritized, or difficult to track.

CivicFix AI introduces a multi-step **AI Civic Operations Agent** that investigates submitted complaints, flags potential nearby duplicates, computes transparent rule-based severity recommendations, routes issues to simulated departments and demonstration teams, and prepares proposed work orders strictly pending human administrator approval.

---

## 2. Key Features

### Public Experience
- **Modern 3D Motion Landing Page (`/`)**: Interactive mouse-reactive 3D photo showcase deck with sweeping AI scan beam, 6 photorealistic local civic-issue cards with 3D perspective tilt (`framer-motion`), scroll progress rail, drifting aurora glow, and live architecture marquee (`prefers-reduced-motion` safe).
- **Public Civic Transparency Board (`/transparency`)**: No login required. Live aggregate KPIs, category & priority charts, SLA overdue counts, and an **anonymized OpenStreetMap issue map** exposing zero citizen PII or internal logs.
- **Unified Role-Based Authentication (`/login`, `/register`)**: Single Sign In / Sign Up surface (no separate admin login tab advertised) with real civic-issue photo carousel, show/hide password toggle, password strength meter, forgot password flow, and automatic server-verified routing (`admin` → `/admin`, `citizen` → `/citizen`).

### Citizen Portal
- **Dashboard (`/citizen`)**: Executive banner, live citizen-scoped KPI counters (animated), and recent complaint tracking.
- **Report an Issue (`/citizen/report`)**:
  - Photo upload (`JPG`/`PNG`/`WEBP`, max 5 MB, validated server-side via Pillow) with preview/replace/remove.
  - **Voice-to-Text Complaint Dictation** (Web Speech API, `en-IN`, zero API key required).
  - Browser geolocation with explicit permission or manual click-to-pin selection on OpenStreetMap.
  - Idempotent submission (`client_request_id`) and automatic AI investigation trigger (with retry support).
- **My Complaints (`/citizen/complaints`) & Details (`/citizen/complaints/:id`)**: Status filters, search, AI summary clearly separated from citizen facts, map view, full timeline, resolution evidence photos, and in-app notifications.
- **Account Settings (`/citizen/profile`)**: Update display name and view server-verified role & active AI mode.

### Municipal Administrator Portal
- **Command Center (`/admin`)**: Executive dark hero banner, **8 live database-driven KPI cards**, **“Investigate All Pending”** one-click batch AI triage button, critical issue alerts, 14-day submission/resolution trend chart, category chart, live issue map, pending work-order approvals, and recent AI tool activity.
- **Incident Management (`/admin/incidents`)**: Search, category/priority/status filters, sorting, pagination, live **prototype SLA badges** (`Overdue` / time left), and **Export CSV**.
- **AI Investigation Center (`/admin/incidents/:id`)**: Separates citizen-submitted facts, AI observations, deterministic backend severity scores (`civicfix-severity-v1`), duplicate candidate review, **Print Brief** (`window.print()`), manual severity/department override + public citizen update note, work order approve/reject/assign/progress/evidence upload, and expandable real backend tool execution logs.
- **Work Order Management (`/admin/work-orders`)**: Enforces `Pending Approval → Approved → Assigned → In Progress → Completed` with mandatory rejection reasons and resolution evidence photos.
- **Interactive Civic Issue Map (`/admin/map`)**: OpenStreetMap pins colored by severity with category/priority/status filters; complaints without coordinates are listed separately rather than placed at invented locations.
- **Analytics (`/admin/analytics`)**: Live Recharts breakdowns (daily trends, category, priority, department, ~1 km hotspots).
- **Departments & Teams (`/admin/departments`, `/admin/teams`)**: View, add new simulated departments/teams, and toggle demonstration team availability (`available` / `busy` / `offline`).
- **Account Settings (`/admin/profile`)**: Update display name and inspect active AI mode.

---

## 3. AI Agent Workflow & Allowlisted Tools

Orchestrated by FastAPI (`backend/app/agent/orchestrator.py`) in either **Live Gemini** mode (manual function calling via `google-genai`) or clearly labelled **Demo Mode**:

| Tool | Responsibility |
|---|---|
| `get_incident_details` | Reads citizen-submitted complaint facts from the database. |
| `analyze_complaint` | Multimodal Gemini analysis (structured Pydantic JSON) or labelled deterministic keyword fallback. |
| `find_similar_complaints` | Deterministic Haversine distance (`300 m`) + category + text similarity + time window duplicate detection (never auto-merges). |
| `assess_severity` | Rule-based scoring (`civicfix-severity-v1`) with documented weights and safety hazard floors. |
| `recommend_department` | Configurable category-to-department mapping across simulated departments. |
| `find_available_team` | Ranks non-offline demo teams by availability, skills, and service-area distance. |
| `create_work_order` | Creates a proposed work order strictly in `pending` approval state. |
| `update_incident_status` | Moves status strictly within `AGENT_ALLOWED_TRANSITIONS`. |
| `log_agent_action` | Persists redacted input, output, execution status, duration, and errors in `agent_logs`. |

---

## 4. Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, React Router, Lucide Icons, Leaflet / React-Leaflet, Recharts, Supabase JS SDK (`Plus Jakarta Sans` + `Inter`).
- **Backend:** Python 3.12+, FastAPI, Pydantic v2, Uvicorn, Supabase Python SDK, Google Gen AI SDK (`google-genai`), Pillow, PyJWT, HTTPX.
- **Database & Storage:** Supabase PostgreSQL with Row Level Security (RLS), Supabase Auth, private `incident-images` Storage bucket.
- **Deployment:** Vercel (frontend), Render (backend), Supabase (database/auth/storage).

---

## 5. Project Structure

```text
CivicFixAI/
├── frontend/
│   ├── public/images/     # 6 local photorealistic civic-issue images
│   ├── src/
│   │   ├── components/    # Motion3D, Badges, Common, IncidentMap, LocationPicker, AgentTimeline
│   │   ├── contexts/      # AuthContext, ToastContext
│   │   ├── layouts/       # AppLayout (sidebar, frosted header, notifications, transitions)
│   │   ├── pages/         # Landing, PublicTransparency, Auth, Profile, citizen/*, admin/*
│   │   ├── services/      # api.ts, supabase.ts
│   │   ├── types/         # TypeScript interfaces
│   │   └── utils/         # constants.ts, exportCsv.ts
│   ├── vercel.json
│   └── .env.example
├── backend/
│   ├── app/
│   │   ├── agent/         # ai_service, analysis, duplicates, orchestrator, routing, severity, similarity, tools
│   │   ├── core/          # config, constants, errors, logging, security
│   │   ├── db/            # store (Supabase + MemoryStore), storage
│   │   ├── routes/        # agent, dashboard, incidents, org, profile_notifications, public, work_orders
│   │   ├── schemas/       # Pydantic request/response models
│   │   ├── services/      # domain, images, sla
│   │   └── main.py
│   ├── tests/             # conftest.py, test_api_and_agent.py
│   ├── render.yaml
│   ├── requirements.txt
│   └── .env.example
├── database/              # schema.sql, policies.sql, seed.sql
├── docs/                  # architecture.md, database-design.md, api-documentation.md
├── .gitignore
├── LICENSE
└── README.md
```

---

## 6. Database & Environment Setup

### Supabase (Already Provisioned)
Project ID: `iolcihcpkgpdeslfruxn` (`ap-south-1`). Schema, RLS policies, and seed scripts live in `database/` (`schema.sql` → `policies.sql` → `seed.sql`).
- Security advisors: **0 lints**.
- Live seeded data: simulated departments, demonstration field teams, demo citizen profiles, civic complaints, flagged duplicate matches, proposed work orders, and AI tool logs.

### Backend Environment (`backend/.env`)
Copy `backend/.env.example` → `backend/.env` and set:
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-side only — never expose in frontend).
- `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`
- **Optional — Enable Live Gemini:**
  ```env
  AI_MODE=gemini
  GEMINI_API_KEY=your_google_ai_studio_key
  GEMINI_MODEL=gemini-2.5-flash
  ```
  When omitted, CivicFix AI runs transparently in clearly labelled **DEMO mode**.

### Frontend Environment (`frontend/.env`)
Copy `frontend/.env.example` → `frontend/.env` and set:
- `VITE_API_BASE_URL=http://localhost:8000/api/v1`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### Promote an Administrator Account
Public registration always creates a `citizen` account. Promote a trusted user in Supabase SQL Editor:
```sql
update public.profiles set role = 'admin' where email = 'your-admin@example.com';
```

---

## 7. Running Locally

```powershell
# Backend (Terminal 1)
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend (Terminal 2)
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

- **App:** http://127.0.0.1:5173
- **Public Transparency Board:** http://127.0.0.1:5173/transparency
- **Swagger API Docs:** http://127.0.0.1:8000/docs
- **Health Check:** http://127.0.0.1:8000/health

---

## 8. Testing & Build Verification

```powershell
# Backend unit & end-to-end tests (10 passed)
cd backend
.\.venv\Scripts\pytest -v

# Frontend TypeScript check & production build (0 errors)
cd frontend
npm run build
```

---

## 9. Deployment

- **Frontend (Vercel):** Root directory `frontend`, build command `npm run build`, output directory `dist`. SPA routing fallback is configured in `frontend/vercel.json`.
- **Backend (Render):** Blueprint ready in `backend/render.yaml` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/health`). Set `FRONTEND_URL` and `CORS_ORIGINS` to your deployed Vercel domain.

---

## 10. Security Considerations & Known Limitations

- **No secrets in frontend:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` stay strictly on the FastAPI backend.
- **Server-side authorization:** Roles are read from `public.profiles` on the server; public sign-up cannot assign `admin`.
- **Human-in-the-loop:** The AI agent cannot approve work orders or mark incidents resolved.
- **Simulated demo mode:** When `GEMINI_API_KEY` is not set, analysis uses deterministic text rules and does not inspect uploaded images; all simulated outputs are explicitly labelled.
- **Notifications:** In-app only (email/SMS/WhatsApp not integrated).

---

## 11. Future Enhancements

- Official municipal system / contractor API integrations
- Multilingual complaint reporting (Marathi, Hindi, English)
- Visual image-similarity embeddings & geospatial hotspot prediction
- Real-time push / email / WhatsApp notifications
- Native mobile application

---

## 12. Submission Placeholders

- **Screenshots:** `[Add screenshots here]`
- **Demo Video Link:** `[Add demo video URL here]`
- **Live Deployment Link:** `[Add Vercel/Render URLs here after deployment]`
