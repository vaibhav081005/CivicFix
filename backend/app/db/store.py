"""Data-access layer.

`Store` is a tiny table-oriented interface with two implementations:

* ``SupabaseStore`` — the real implementation (Supabase PostgREST via the
  official Python SDK, service-role key, parameterised builder methods only).
* ``MemoryStore``   — an in-process implementation used exclusively by the
  automated test-suite (DATA_BACKEND=memory). It is never used in production.

Authorization is enforced in the service layer before any Store call.
"""
from __future__ import annotations

import copy
import logging
import re
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Iterable, Protocol

from app.core.errors import ConflictError, ServiceUnavailableError

logger = logging.getLogger("civicfix.store")


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Store(Protocol):
    def get(self, table: str, id: str) -> dict | None: ...

    def select(self, table: str, *, eq: dict | None = None, in_: dict | None = None,
               gte: dict | None = None, lte: dict | None = None, neq: dict | None = None,
               search: tuple[Iterable[str], str] | None = None, order: str | None = "created_at",
               desc: bool = True, limit: int | None = None, offset: int = 0) -> list[dict]: ...

    def count(self, table: str, *, eq: dict | None = None, in_: dict | None = None,
              gte: dict | None = None, neq: dict | None = None,
              search: tuple[Iterable[str], str] | None = None) -> int: ...

    def insert(self, table: str, row: dict) -> dict: ...

    def update(self, table: str, id: str, patch: dict, *, expect: dict | None = None) -> dict | None: ...


_SEARCH_SAFE = re.compile(r"[^\w\s\-./]", re.UNICODE)


def sanitize_search(term: str) -> str:
    """Strip characters that have meaning in PostgREST filter syntax."""
    return _SEARCH_SAFE.sub(" ", term or "").strip()[:80]


# ---------------------------------------------------------------------------
# Supabase implementation
# ---------------------------------------------------------------------------
class SupabaseStore:
    def __init__(self, client: Any) -> None:
        self.client = client

    # -- helpers -------------------------------------------------------------
    @staticmethod
    def _apply_filters(q, eq=None, in_=None, gte=None, lte=None, neq=None, search=None):
        for k, v in (eq or {}).items():
            q = q.is_(k, "null") if v is None else q.eq(k, v)
        for k, v in (in_ or {}).items():
            q = q.in_(k, list(v))
        for k, v in (gte or {}).items():
            q = q.gte(k, v)
        for k, v in (lte or {}).items():
            q = q.lte(k, v)
        for k, v in (neq or {}).items():
            q = q.not_.is_(k, "null") if v is None else q.neq(k, v)
        if search:
            fields, term = search
            term = sanitize_search(term)
            if term:
                q = q.or_(",".join(f"{f}.ilike.%{term}%" for f in fields))
        return q

    @staticmethod
    def _run(q):
        try:
            return q.execute()
        except Exception as exc:  # postgrest.APIError, httpx errors …
            code = getattr(exc, "code", None)
            if code == "23505":
                raise ConflictError("This record conflicts with an existing one (duplicate).") from exc
            if code in ("23503", "23514", "22P02"):
                raise ConflictError("The request violates a data constraint.", details={"db_code": code}) from exc
            logger.error("Database request failed: %s", type(exc).__name__)
            raise ServiceUnavailableError("The database is temporarily unavailable. Please retry.") from exc

    # -- API -----------------------------------------------------------------
    def get(self, table: str, id: str) -> dict | None:
        res = self._run(self.client.table(table).select("*").eq("id", id).limit(1))
        return res.data[0] if res.data else None

    def select(self, table, *, eq=None, in_=None, gte=None, lte=None, neq=None, search=None,
               order="created_at", desc=True, limit=None, offset=0):
        q = self.client.table(table).select("*")
        q = self._apply_filters(q, eq, in_, gte, lte, neq, search)
        if order:
            q = q.order(order, desc=desc)
        if limit is not None:
            q = q.range(offset, offset + limit - 1)
        else:
            q = q.limit(5000)
        return self._run(q).data or []

    def count(self, table, *, eq=None, in_=None, gte=None, neq=None, search=None) -> int:
        q = self.client.table(table).select("id", count="exact")
        q = self._apply_filters(q, eq, in_, gte, None, neq, search).limit(1)
        res = self._run(q)
        return int(res.count or 0)

    def insert(self, table: str, row: dict) -> dict:
        res = self._run(self.client.table(table).insert(row))
        return res.data[0]

    def update(self, table: str, id: str, patch: dict, *, expect: dict | None = None) -> dict | None:
        q = self.client.table(table).update(patch).eq("id", id)
        for k, v in (expect or {}).items():
            q = q.is_(k, "null") if v is None else q.eq(k, v)
        res = self._run(q)
        return res.data[0] if res.data else None


# ---------------------------------------------------------------------------
# In-memory implementation (tests only)
# ---------------------------------------------------------------------------
_UNIQUE_RULES: dict[str, list] = {
    # mirrors partial unique indexes in database/schema.sql
    "work_orders": [lambda a, b: a["incident_id"] == b["incident_id"]
                    and a.get("approval_status") in ("pending", "approved")
                    and b.get("approval_status") in ("pending", "approved")
                    and a.get("work_status") not in ("completed", "cancelled")
                    and b.get("work_status") not in ("completed", "cancelled")],
    "agent_runs": [lambda a, b: a["incident_id"] == b["incident_id"]
                   and a.get("status") == "running" and b.get("status") == "running"],
    "incidents": [lambda a, b: a.get("client_request_id") and a.get("client_request_id") == b.get("client_request_id")
                  and a.get("citizen_id") == b.get("citizen_id")],
    "duplicate_matches": [lambda a, b: a["incident_id"] == b["incident_id"]
                          and a["matched_incident_id"] == b["matched_incident_id"]],
}


class MemoryStore:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict]] = {}
        self._lock = threading.RLock()

    def _rows(self, table: str) -> list[dict]:
        return self.tables.setdefault(table, [])

    @staticmethod
    def _match(row, eq=None, in_=None, gte=None, lte=None, neq=None, search=None) -> bool:
        for k, v in (eq or {}).items():
            if row.get(k) != v:
                return False
        for k, v in (in_ or {}).items():
            if row.get(k) not in set(v):
                return False
        for k, v in (gte or {}).items():
            cur = row.get(k)
            if cur is None or (str(cur) < str(v) if isinstance(v, str) else cur < v):
                return False
        for k, v in (lte or {}).items():
            cur = row.get(k)
            if cur is None or (str(cur) > str(v) if isinstance(v, str) else cur > v):
                return False
        for k, v in (neq or {}).items():
            if row.get(k) == v:
                return False
        if search:
            fields, term = search
            term = sanitize_search(term).lower()
            if term and not any(term in str(row.get(f) or "").lower() for f in fields):
                return False
        return True

    def get(self, table, id):
        with self._lock:
            for r in self._rows(table):
                if r["id"] == id:
                    return copy.deepcopy(r)
        return None

    def select(self, table, *, eq=None, in_=None, gte=None, lte=None, neq=None, search=None,
               order="created_at", desc=True, limit=None, offset=0):
        with self._lock:
            rows = [copy.deepcopy(r) for r in self._rows(table) if self._match(r, eq, in_, gte, lte, neq, search)]
        if order:
            rows.sort(key=lambda r: (r.get(order) is None, str(r.get(order) or "")), reverse=desc)
        if limit is not None:
            rows = rows[offset: offset + limit]
        return rows

    def count(self, table, *, eq=None, in_=None, gte=None, neq=None, search=None):
        return len(self.select(table, eq=eq, in_=in_, gte=gte, neq=neq, search=search, order=None))

    def insert(self, table, row):
        with self._lock:
            new = dict(row)
            new.setdefault("id", str(uuid.uuid4()))
            new.setdefault("created_at", utcnow_iso())
            if table in ("incidents", "work_orders"):
                new.setdefault("updated_at", new["created_at"])
            for rule in _UNIQUE_RULES.get(table, []):
                if any(rule(new, existing) for existing in self._rows(table)):
                    raise ConflictError("This record conflicts with an existing one (duplicate).")
            self._rows(table).append(new)
            return copy.deepcopy(new)

    def update(self, table, id, patch, *, expect=None):
        with self._lock:
            for r in self._rows(table):
                if r["id"] == id:
                    if expect and any(r.get(k) != v for k, v in expect.items()):
                        return None
                    candidate = {**r, **patch}
                    for rule in _UNIQUE_RULES.get(table, []):
                        if any(rule(candidate, other) for other in self._rows(table) if other["id"] != id):
                            raise ConflictError("This record conflicts with an existing one (duplicate).")
                    r.update(patch)
                    if table in ("incidents", "work_orders"):
                        r["updated_at"] = utcnow_iso()
                    return copy.deepcopy(r)
        return None


# ---------------------------------------------------------------------------
# Factory
# ---------------------------------------------------------------------------
_store: Store | None = None
_store_lock = threading.Lock()


def build_supabase_client(url: str, key: str):
    from supabase import create_client
    return create_client(url, key)


def get_store() -> Store:
    global _store
    if _store is None:
        with _store_lock:
            if _store is None:
                from app.core.config import get_settings
                s = get_settings()
                if s.data_backend == "memory":
                    _store = MemoryStore()
                else:
                    if not s.supabase_configured:
                        raise ServiceUnavailableError(
                            "Database is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY "
                            "in backend/.env (see README > Supabase configuration).",
                            code="database_not_configured")
                    _store = SupabaseStore(build_supabase_client(s.supabase_url, s.supabase_service_role_key))
    return _store


def set_store(store: Store | None) -> None:
    """Override the global store (tests)."""
    global _store
    _store = store
