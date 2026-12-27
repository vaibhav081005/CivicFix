# CivicFix AI — REST API Documentation

Base URL (local): `http://localhost:8000`
Interactive OpenAPI / Swagger UI: `http://localhost:8000/docs`

All `/api/v1/*` endpoints require `Authorization: Bearer <supabase_access_token>`.

Errors follow a consistent JSON envelope:
```json
{ "error": { "code": "validation_error", "message": "Invalid request data.", "details": null } }
```

## Endpoints

### System
- `GET /health` — Public health check showing AI mode, Supabase configuration status, and any config warnings.

### Profile & Notifications
- `GET /api/v1/profile/me` — Current authenticated user's profile and server-verified role.
- `PATCH /api/v1/profile/me` — Update own display name (`full_name`).
- `GET /api/v1/notifications` — List own notifications and unread count.
- `PATCH /api/v1/notifications/{notification_id}/read` — Mark a notification read.
- `PATCH /api/v1/notifications/read-all` — Mark all own notifications read.

### Incidents
- `POST /api/v1/incidents/upload-image` — Upload JPG/PNG/WEBP image (max 5 MB, validated via Pillow) to private storage.
- `POST /api/v1/incidents` — Create a complaint (`client_request_id` idempotency supported).
- `GET /api/v1/incidents` — Paginated list with search, status, category, severity, and sort. Citizens see only their own.
- `GET /api/v1/incidents/{incident_id}` — Detailed view with timeline and work orders (internal logs hidden from citizens).
- `PATCH /api/v1/incidents/{incident_id}` — Admin override for severity, department, status, or note.
- `POST /api/v1/incidents/{incident_id}/investigate` — Trigger or retry AI investigation.
- `GET /api/v1/incidents/{incident_id}/logs` — Admin-only: agent runs and tool execution logs.
- `GET /api/v1/incidents/{incident_id}/duplicates` — Admin-only: flagged duplicate candidates.
- `PATCH /api/v1/incidents/{incident_id}/duplicates/{match_id}` — Admin-only: mark confirmed or not duplicate.

### Agent
- `POST /api/v1/agent/investigate/{incident_id}` — Trigger agent investigation.
- `POST /api/v1/agent/investigate-pending?limit=10` — Admin-only: batch triage all `submitted` complaints.
- `GET /api/v1/agent/status/{incident_id}` — Check investigation run status.
- `GET /api/v1/agent/activity` — Admin-only: recent global tool executions.

### Public Transparency (No Auth Required)
- `GET /api/v1/public/overview` — Aggregate counts, category/department/priority distributions, overdue SLA count, and anonymized map pins (zero citizen PII).

### Departments & Teams
- `GET /api/v1/departments` — List simulated departments.
- `POST /api/v1/departments` — Admin-only: create department.
- `GET /api/v1/teams` — List demonstration field teams.
- `POST /api/v1/teams` — Admin-only: create team.
- `PATCH /api/v1/teams/{team_id}` — Admin-only: update availability, service area, or skills.

### Work Orders (Admin-only)
- `GET /api/v1/work-orders` — List work orders filtered by `approval_status` / `work_status`.
- `POST /api/v1/work-orders` — Manually create a work order.
- `POST /api/v1/work-orders/{work_order_id}/approve` — Approve pending work order and optionally assign team.
- `POST /api/v1/work-orders/{work_order_id}/reject` — Reject pending work order with required `rejection_reason`.
- `PATCH /api/v1/work-orders/{work_order_id}/status` — Progress approved work order (`assigned` → `in_progress` → `completed` with optional evidence photo).

### Dashboard Analytics
- `GET /api/v1/dashboard/stats` — Scoped KPI counts (`citizen` or `admin`).
- `GET /api/v1/dashboard/trends?days=14` — Admin-only: daily submission/resolution counts.
- `GET /api/v1/dashboard/category-distribution` — Admin-only: category, department, priority, status, and hotspot breakdowns.
