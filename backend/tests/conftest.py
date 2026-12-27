"""Shared pytest fixtures using the isolated MemoryStore and MemoryImageStorage."""
from __future__ import annotations

import io
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATA_BACKEND"] = "memory"
os.environ["APP_ENV"] = "test"
os.environ["AI_MODE"] = "demo"

from app.core.config import get_settings
from app.core.security import CurrentUser, get_current_user
from app.db.storage import MemoryImageStorage, set_storage
from app.db.store import MemoryStore, set_store
from app.main import create_app


CITIZEN_1 = CurrentUser(id="user-citizen-1", email="citizen1@example.com", role="citizen", full_name="Asha Citizen")
CITIZEN_2 = CurrentUser(id="user-citizen-2", email="citizen2@example.com", role="citizen", full_name="Ravi Citizen")
ADMIN_1 = CurrentUser(id="user-admin-1", email="admin@example.com", role="admin", full_name="Meera Admin")


def seed_org(store: MemoryStore) -> dict:
    """Seed minimal departments, teams, and user profiles for tests."""
    for u in (CITIZEN_1, CITIZEN_2, ADMIN_1):
        store.insert("profiles", {"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role})

    d_road = store.insert("departments", {
        "name": "Road Maintenance",
        "supported_categories": ["road_damage", "pedestrian_safety"],
        "is_active": True,
        "is_demo_data": True,
    })
    d_waste = store.insert("departments", {
        "name": "Solid Waste Management",
        "supported_categories": ["garbage_overflow"],
        "is_active": True,
        "is_demo_data": True,
    })
    d_water = store.insert("departments", {
        "name": "Water Supply",
        "supported_categories": ["water_leakage"],
        "is_active": True,
        "is_demo_data": True,
    })
    d_elec = store.insert("departments", {
        "name": "Electrical Maintenance",
        "supported_categories": ["broken_streetlight"],
        "is_active": True,
        "is_demo_data": True,
    })
    d_infra = store.insert("departments", {
        "name": "Public Infrastructure",
        "supported_categories": ["public_infrastructure", "pedestrian_safety", "other"],
        "is_active": True,
        "is_demo_data": True,
    })

    t_road_a = store.insert("teams", {
        "department_id": d_road["id"],
        "team_name": "Road Repair Unit A (Demo)",
        "service_area": "Kothrud",
        "skills": ["road_damage", "pothole_patching"],
        "availability": "available",
        "latitude": 18.5074,
        "longitude": 73.8077,
        "service_radius_km": 7.0,
        "is_demo_data": True,
    })
    t_road_off = store.insert("teams", {
        "department_id": d_road["id"],
        "team_name": "Road Repair Offline (Demo)",
        "service_area": "South",
        "skills": ["road_damage"],
        "availability": "offline",
        "latitude": 18.5018,
        "longitude": 73.8636,
        "service_radius_km": 10.0,
        "is_demo_data": True,
    })
    return {
        "departments": {
            "road": d_road,
            "waste": d_waste,
            "water": d_water,
            "elec": d_elec,
            "infra": d_infra,
        },
        "teams": {"road_a": t_road_a, "road_off": t_road_off},
    }


def make_png_bytes(width: int = 64, height: int = 64) -> bytes:
    img = Image.new("RGB", (width, height), color=(20, 184, 166))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def env():
    get_settings.cache_clear()
    store = MemoryStore()
    storage = MemoryImageStorage()
    set_store(store)
    set_storage(storage)
    org = seed_org(store)
    app = create_app()
    active_user = {"current": CITIZEN_1}

    def _override_user():
        return active_user["current"]

    app.dependency_overrides[get_current_user] = _override_user
    client = TestClient(app)

    def as_user(user: CurrentUser):
        active_user["current"] = user

    yield {"client": client, "store": store, "storage": storage, "org": org, "as_user": as_user}
    set_store(None)
    set_storage(None)
