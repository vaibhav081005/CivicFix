# CivicFix AI — Database Design

SQL scripts live in `database/` and are idempotent (safe to re-run):
1. `database/schema.sql` — Tables, constraints, indexes, triggers, `private` schema.
2. `database/policies.sql` — RLS enablement, grants, policies, and private `incident-images` storage bucket.
3. `database/seed.sql` — Clearly labelled simulated departments, demonstration teams, and 6 sample incidents.

## Tables

| Table | Purpose |
|---|---|
| `profiles` | User profile linked to `auth.users` (`role`: `citizen` or `admin`). Created automatically as `citizen` by trigger `private.handle_new_user()`. |
| `departments` | Simulated municipal departments with `supported_categories` and `is_demo_data`. |
| `teams` | Demonstration field teams linked to departments, with coordinates, `service_radius_km`, `skills`, and `availability`. |
| `incidents` | Citizen complaints, coordinates (paired check constraint), storage path `image_url`, severity, status, AI summary, and `client_request_id` idempotency key. |
| `duplicate_matches` | Flagged nearby duplicates with `similarity_score`, `distance_meters`, `match_reason`, and human `review_status`. |
| `work_orders` | Proposed and approved work orders. Enforces `wo_rejection_needs_reason`, `wo_work_requires_approval`, and at most one open work order per incident. |
| `agent_runs` | One row per AI investigation run (`mode`, `model`, `status`, structured `result` JSONB). |
| `agent_logs` | Every individual tool execution (`tool_name`, `action`, `input_data`, `output_data`, `execution_status`, `duration_ms`, `error_message`). |
| `incident_updates` | Audit timeline entries (`citizen`, `admin`, `agent`, `system`) with optional `is_internal` flag and evidence `image_url`. |
| `notifications` | In-app user notifications (`is_read`). |

## Promoting an Administrator

Public sign-up always assigns `role = 'citizen'`. Promote a trusted account in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin'
where email = 'admin@yourdomain.com';
```
