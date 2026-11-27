from __future__ import annotations

import json
import os
import secrets
import sqlite3
import csv
from datetime import datetime
from hashlib import sha256
from pathlib import Path
from typing import Any

from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


TABLES = {
    "profiles",
    "crops",
    "livestock",
    "inventory",
    "equipment",
    "financial_records",
    "products",
    "orders",
    "alerts",
    "farm_logs",
    "crop_plans",
    "irrigation_schedules",
    "diagnoses",
    "government_schemes",
    "crop_encyclopedia",
    "farm_mapping",
}

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "smartfarm.sqlite3"
DISEASE_CSV_PATH = BASE_DIR.parent / "public" / "plant_diseases.csv"


class AuthRequest(BaseModel):
    username: str
    password: str
    farm_type: str | None = None
    gmail_id: str | None = None


class DiagnoseRequest(BaseModel):
    image_url: str
    plant_name: str | None = None
    symptoms: list[str] | None = None


class DiagnoseResponse(BaseModel):
    disease: str
    confidence: float
    treatment: str
    prevention: str | None = None
    severity: str | None = None
    fertilizer: str | None = None
    recovery_advice: str | None = None
    source: str = "fastapi"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="SmartFarm FastAPI", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def utc_now() -> str:
    return datetime.utcnow().isoformat(timespec="seconds") + "Z"


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    salt = salt or secrets.token_hex(16)
    digest = sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()
    return salt, digest


def verify_password(password: str, salt: str, password_hash: str) -> bool:
    _, digest = hash_password(password, salt)
    return digest == password_hash


def encode_payload(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False)


def decode_payload(value: str | None) -> dict[str, Any]:
    if not value:
        return {}
    try:
        data = json.loads(value)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def record_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        **decode_payload(row["data"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def ensure_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS auth_users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password_salt TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS records (
                table_name TEXT NOT NULL,
                id TEXT NOT NULL,
                data TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (table_name, id)
            );
            """
        )


def seed_record(table: str, row: dict[str, Any]) -> None:
    with get_conn() as conn:
        existing_count = conn.execute("SELECT COUNT(*) AS count FROM records WHERE table_name = ?", (table,)).fetchone()["count"]
        if existing_count:
            return

    now = utc_now()
    row_id = row.get("id") or f"{table}-{secrets.token_hex(8)}"
    row = {**row}
    row["id"] = row_id
    row.setdefault("created_at", now)
    row.setdefault("updated_at", now)
    with get_conn() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO records (table_name, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (table, row_id, encode_payload(row), row["created_at"], row["updated_at"]),
        )
        conn.commit()


def seed_demo_data() -> None:
    now = utc_now()
    demo_id = "demo-user"
    salt, password_hash = hash_password("demo12345")
    with get_conn() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO auth_users (id, username, password_salt, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (demo_id, "demo_user1", salt, password_hash, now, now),
        )
        conn.commit()

    seed_record("profiles", {
        "id": demo_id,
        "username": "demo_user1",
        "email": "demo_user1@miaoda.com",
        "gmail_id": None,
        "phone": None,
        "role": "user",
        "farm_type": "both",
        "location": "Local Demo",
        "created_at": now,
        "updated_at": now,
    })
    seed_record("crops", {"owner_id": demo_id, "name": "Tomato", "variety": "Cherry", "field_assigned": "North Field", "planting_date": "2026-05-01", "expected_harvest_date": "2026-08-15", "actual_harvest_date": None, "growth_stage": "vegetative", "expected_yield": 120, "actual_yield": None, "notes": "Healthy growth", "image_url": None})
    seed_record("livestock", {"owner_id": demo_id, "animal_type": "Goat", "breed": "Local", "count": 4, "date_acquired": "2026-01-10", "weight": 24.5, "condition_notes": "Good condition", "last_vet_visit": "2026-04-12", "next_vaccination_date": "2026-07-12", "image_url": None})
    seed_record("inventory", {"owner_id": demo_id, "item_name": "Urea", "category": "Fertilizer", "quantity": 40, "unit": "bags", "reorder_threshold": 10})
    seed_record("equipment", {"owner_id": demo_id, "name": "Tractor", "equipment_type": "Machinery", "purchase_date": "2025-03-11", "last_maintenance_date": "2026-05-01", "next_maintenance_date": "2026-08-01", "condition": "Good", "notes": "Ready for field work"})
    seed_record("financial_records", {"owner_id": demo_id, "record_type": "income", "amount": 25000, "category": "Crop Sales", "description": "Tomato harvest", "record_date": "2026-06-01"})
    seed_record("products", {"owner_id": demo_id, "name": "Fresh Tomatoes", "description": "Organic cherry tomatoes", "price": 3.5, "quantity_available": 120, "image_url": None})
    seed_record("orders", {"product_id": "products-1", "seller_id": demo_id, "buyer_name": "Green Mart", "buyer_contact": "+1000000000", "quantity": 25, "total_amount": 87.5, "status": "pending", "payment_status": "unpaid", "order_date": "2026-06-12"})
    seed_record("alerts", {"user_id": demo_id, "alert_type": "low_stock", "title": "Urea stock low", "message": "Reorder before the next fertilizer cycle.", "is_read": False})
    seed_record("farm_logs", {"owner_id": demo_id, "log_date": "2026-06-15", "activity_type": "Irrigation", "description": "Checked the drip lines", "cost": 0})
    seed_record("crop_plans", {"owner_id": demo_id, "location": "Plot A", "season": "Summer", "soil_type": "Loamy", "available_space": 250, "recommended_crops": [{"name": "Tomato", "expected_yield_per_sqm": 3.2, "care_difficulty": "Medium", "description": "High value crop for summer."}]})
    seed_record("irrigation_schedules", {"owner_id": demo_id, "plant_name": "Tomato", "zone": "North", "watering_days": ["Mon", "Thu"], "watering_time": "06:00", "daily_water_usage": 120})
    seed_record("diagnoses", {"owner_id": demo_id, "plant_name": "Tomato", "symptoms": ["brown spots"], "image_url": None, "diagnosis_result": "Crop Leaf Spot", "confidence_score": 0.89, "treatment_suggestions": "Remove affected leaves, improve airflow, and apply an appropriate fungicide if the spread continues.", "diagnosis_date": "2026-06-19"})
    seed_record("government_schemes", {"scheme_name": "Crop Insurance Plus", "scheme_type": "insurance", "description": "Coverage for weather-related crop losses.", "eligibility": "Registered farmers", "application_deadline": None, "link": None})
    seed_record("crop_encyclopedia", {"name": "Tomato", "image_url": None, "soil_type": "Well-drained loam", "growing_season": "Summer", "expected_yield": "25-40 tons/ha", "recommended_fertilizers": "NPK 19-19-19", "description": "Popular high-value vegetable crop."})
    seed_record("farm_mapping", {"owner_id": demo_id, "grid_position": "A1", "crop_assigned": "Tomato", "crop_color": "#10b981"})


def init_db() -> None:
    ensure_db()
    seed_demo_data()


def all_records(table: str) -> list[dict[str, Any]]:
    if table not in TABLES:
        raise HTTPException(status_code=404, detail=f"Unknown table: {table}")
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM records WHERE table_name = ?", (table,)).fetchall()
    return [record_to_dict(row) for row in rows]


def get_record(table: str, row_id: str) -> dict[str, Any] | None:
    if table not in TABLES:
        raise HTTPException(status_code=404, detail=f"Unknown table: {table}")
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM records WHERE table_name = ? AND id = ?", (table, row_id)).fetchone()
    return record_to_dict(row) if row else None


def filter_records(table: str, filters: dict[str, Any]) -> list[dict[str, Any]]:
    rows = all_records(table)
    result: list[dict[str, Any]] = []
    for row in rows:
        match = True
        for key, expected in filters.items():
            if expected in (None, ""):
                continue
            if str(row.get(key)) != str(expected):
                match = False
                break
        if match:
            result.append(row)
    return result


def sort_records(rows: list[dict[str, Any]], order_by: str | None, ascending: bool) -> list[dict[str, Any]]:
    if not rows:
        return rows
    key = order_by or "created_at"
    return sorted(rows, key=lambda row: row.get(key) or "", reverse=not ascending)


def list_table(table: str, filters: dict[str, Any], order_by: str | None, ascending: bool, limit: int | None) -> list[dict[str, Any]]:
    rows = sort_records(filter_records(table, filters), order_by, ascending)
    if table == "orders":
        products = {row["id"]: row for row in all_records("products")}
        for row in rows:
            row["product"] = products.get(row.get("product_id"))
    if limit is not None:
        return rows[:limit]
    return rows


def save_record(table: str, payload: dict[str, Any], row_id: str | None = None) -> dict[str, Any]:
    if table not in TABLES:
        raise HTTPException(status_code=404, detail=f"Unknown table: {table}")
    now = utc_now()
    current_id = row_id or payload.get("id") or f"{table}-{secrets.token_hex(8)}"
    existing = get_record(table, current_id)
    base = existing or {}
    merged = {**base, **payload, "id": current_id}
    merged.pop("product", None)
    merged.setdefault("created_at", base.get("created_at") or now)
    merged["updated_at"] = now
    with get_conn() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO records (table_name, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (table, current_id, encode_payload(merged), merged["created_at"], merged["updated_at"]),
        )
        conn.commit()
    return merged


def delete_record(table: str, row_id: str) -> None:
    if table not in TABLES:
        raise HTTPException(status_code=404, detail=f"Unknown table: {table}")
    with get_conn() as conn:
        cursor = conn.execute("DELETE FROM records WHERE table_name = ? AND id = ?", (table, row_id))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail=f"{table} row not found")
        conn.commit()


def get_recovery_plan(plant_name: str, disease_name: str, symptoms: list[str]) -> tuple[str, str]:
    text = f"{plant_name} {disease_name} {' '.join(symptoms)}".lower()
    if any(word in text for word in ["wilt", "root", "blight", "rot", "fusarium", "bacterial"]):
        fertilizer = "Pause nitrogen-rich fertilizer until drainage and roots recover. Use low-nitrogen NPK 5-10-10 or 10-20-20 at the soil-test rate."
    elif any(word in text for word in ["mildew", "rust", "spot", "fung"]):
        fertilizer = "Avoid excess nitrogen. Use low-nitrogen NPK 5-10-10 or 10-20-10 with potassium, after checking soil moisture and pH."
    elif any(word in text for word in ["yellow", "chlorosis", "pale", "white", "deficien"]):
        fertilizer = "Test soil pH first. Use balanced NPK 10-10-10 and add only a confirmed micronutrient deficiency, such as iron chelate or magnesium sulfate."
    else:
        fertilizer = "Use balanced NPK 10-10-10 at label rate after a soil test. Do not fertilize severely damaged plants until stress improves."

    recovery_advice = "Remove severely affected tissue, sanitize tools, improve airflow, water at soil level, and monitor the plant every day for 7-14 days."
    return fertilizer, recovery_advice


def diagnose_from_symptoms(payload: DiagnoseRequest) -> DiagnoseResponse:
    symptoms = [item.strip().lower() for item in (payload.symptoms or []) if item.strip()]
    plant_name = (payload.plant_name or "").strip().lower()
    symptom_blob = " ".join(symptoms)

    if not DISEASE_CSV_PATH.exists():
        fertilizer, recovery_advice = get_recovery_plan(payload.plant_name or "Crop", "unknown plant stress", symptoms)
        return DiagnoseResponse(
            disease=f"{payload.plant_name or 'Crop'} Stress",
            confidence=0.72,
            treatment="Inspect the plant manually, confirm the symptoms, and adjust irrigation and nutrition.",
            prevention="Monitor the crop weekly and keep image records for comparison.",
            severity="low",
            fertilizer=fertilizer,
            recovery_advice=recovery_advice,
        )

    ranked: list[tuple[float, dict[str, str]]] = []
    with DISEASE_CSV_PATH.open("r", encoding="utf-8-sig", newline="") as csv_file:
        for row in csv.DictReader(csv_file):
            disease_text = " ".join([
                str(row.get("disease_name") or ""),
                str(row.get("symptoms") or ""),
            ]).lower()
            try:
                score = float(row.get("confidence") or 0.7) * 0.45
            except ValueError:
                score = 0.315

            row_plant = str(row.get("plant_type") or "").lower()
            if plant_name and (plant_name in row_plant or row_plant in plant_name):
                score += 0.35

            for keyword in symptoms:
                for word in keyword.split():
                    if len(word) > 2 and word in disease_text:
                        score += 0.12

            ranked.append((score, row))

    if not ranked:
        return DiagnoseResponse(
            disease="Unknown Plant Disease",
            confidence=0.65,
            treatment="Inspect the plant closely and consult a local agricultural specialist.",
            prevention="Monitor water, airflow, and crop spacing.",
            severity="unknown",
        )

    ranked.sort(
        key=lambda item: (
            -item[0],
            -float(item[1].get("confidence") or 0),
            str(item[1].get("disease_name") or ""),
        )
    )
    row = ranked[0][1]
    try:
        confidence = min(0.99, float(row.get("confidence") or 0.70))
    except ValueError:
        confidence = 0.70

    if plant_name and plant_name not in str(row.get("plant_type") or "").lower():
        confidence = min(confidence, 0.82)

    fertilizer, recovery_advice = get_recovery_plan(
        payload.plant_name or str(row.get("plant_type") or "Crop"),
        str(row.get("disease_name") or ""),
        symptoms,
    )

    return DiagnoseResponse(
        disease=str(row.get("disease_name") or "Unknown Plant Disease"),
        confidence=confidence,
        treatment=str(row.get("treatment") or "Inspect the plant and follow local crop guidance."),
        prevention=str(row.get("prevention") or "Monitor crop conditions regularly."),
        severity=str(row.get("severity") or "medium").lower(),
        fertilizer=fertilizer,
        recovery_advice=recovery_advice,
        source="kaggle-plantvillage-csv",
    )


def get_stats(user_id: str, farm_type: str) -> dict[str, Any]:
    crops = filter_records("crops", {"owner_id": user_id})
    financial_records = filter_records("financial_records", {"owner_id": user_id})
    orders = filter_records("orders", {"seller_id": user_id})
    irrigation = filter_records("irrigation_schedules", {"owner_id": user_id}) if farm_type == "urban" else []
    total_revenue = sum(float(row.get("amount") or 0) for row in financial_records if row.get("record_type") == "income")
    total_expenses = sum(float(row.get("amount") or 0) for row in financial_records if row.get("record_type") == "expense")
    pending_orders = sum(1 for row in orders if row.get("status") == "pending")
    if farm_type == "rural":
        return {"total_crop_area": len(crops) * 2.5, "active_crops": len(crops), "total_revenue": total_revenue, "total_expenses": total_expenses, "water_usage": 0, "pending_orders": pending_orders}
    return {"active_crops": 0, "active_plants": len(crops), "water_usage": sum(float(row.get("daily_water_usage") or 0) for row in irrigation), "total_revenue": total_revenue, "total_expenses": total_expenses, "pending_orders": pending_orders}


def get_unread_alert_count(user_id: str) -> int:
    return sum(1 for row in filter_records("alerts", {"user_id": user_id}) if not bool(row.get("is_read")))


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "SmartFarm FastAPI service is running"}


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/register")
def register(payload: AuthRequest) -> dict[str, Any]:
    username = payload.username.strip()
    if not username or not payload.password:
        raise HTTPException(status_code=422, detail="Username and password are required")
    with get_conn() as conn:
        existing = conn.execute("SELECT id FROM auth_users WHERE username = ?", (username,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="User already registered")
        user_id = f"user-{secrets.token_hex(8)}"
        salt, password_hash = hash_password(payload.password)
        now = utc_now()
        conn.execute("INSERT INTO auth_users (id, username, password_salt, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", (user_id, username, salt, password_hash, now, now))
        conn.commit()
    profile = save_record("profiles", {"id": user_id, "username": username, "email": f"{username}@miaoda.com", "gmail_id": payload.gmail_id, "phone": None, "role": "user", "farm_type": payload.farm_type or "both", "location": "Local Farm"})
    return {"user": {"id": user_id, "username": username, "email": profile.get("email")}, "profile": profile}


@app.post("/api/auth/login")
def login(payload: AuthRequest) -> dict[str, Any]:
    username = payload.username.strip()
    with get_conn() as conn:
        auth_row = conn.execute("SELECT * FROM auth_users WHERE username = ?", (username,)).fetchone()
    if not auth_row:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    auth = dict(auth_row)
    if not verify_password(payload.password, auth["password_salt"], auth["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    profile = get_record("profiles", auth["id"]) or save_record("profiles", {"id": auth["id"], "username": username, "email": f"{username}@miaoda.com", "phone": None, "role": "user", "farm_type": payload.farm_type or "both", "location": "Local Farm"})
    return {"user": {"id": auth["id"], "username": username, "email": profile.get("email")}, "profile": profile}


@app.get("/api/auth/me/{user_id}")
def me(user_id: str) -> dict[str, Any]:
    profile = get_record("profiles", user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return {"user": {"id": user_id, "username": profile.get("username"), "email": profile.get("email")}, "profile": profile}


@app.get("/api/profile/{user_id}")
def profile(user_id: str) -> dict[str, Any]:
    record = get_record("profiles", user_id)
    if not record:
        raise HTTPException(status_code=404, detail="Profile not found")
    return record


@app.put("/api/profile/{user_id}")
def update_profile(user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    return save_record("profiles", payload, user_id)


@app.get("/api/dashboard-stats/{user_id}/{farm_type}")
def dashboard_stats(user_id: str, farm_type: str) -> dict[str, Any]:
    return get_stats(user_id, farm_type)


@app.get("/api/alerts/unread-count/{user_id}")
def unread_count(user_id: str) -> dict[str, int]:
    return {"count": get_unread_alert_count(user_id)}


@app.get("/api/table/{table}")
async def get_table(
    table: str,
    request: Request,
    order_by: str | None = Query(default=None),
    ascending: bool = Query(default=True),
    limit: int | None = Query(default=None),
) -> list[dict[str, Any]]:
    filters = {key: value for key, value in request.query_params.items() if key not in {"order_by", "ascending", "limit"}}
    return list_table(table, filters, order_by, ascending, limit)


@app.post("/api/table/{table}")
def create_table(table: str, payload: dict[str, Any]) -> dict[str, Any]:
    return save_record(table, payload)


@app.put("/api/table/{table}/{row_id}")
def update_table(table: str, row_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    return save_record(table, payload, row_id)


@app.patch("/api/table/{table}/{row_id}")
def patch_table(table: str, row_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    return save_record(table, payload, row_id)


@app.delete("/api/table/{table}/{row_id}")
def remove_table(table: str, row_id: str) -> dict[str, str]:
    delete_record(table, row_id)
    return {"status": "ok"}


@app.post("/api/table/{table}/upsert")
def upsert_table(table: str, payload: dict[str, Any]) -> dict[str, Any]:
    conflict = payload.pop("__conflict__", None)
    if conflict:
        fields = [item.strip() for item in str(conflict).split(",") if item.strip()]
        if fields:
            matches = list_table(table, {field: payload.get(field) for field in fields}, None, True, 1)
            if matches:
                return save_record(table, payload, matches[0]["id"])
    if payload.get("id") and get_record(table, payload["id"]):
        return save_record(table, payload, payload["id"])
    return save_record(table, payload)


@app.get("/api/diagnoses")
def get_diagnoses(user_id: str) -> list[dict[str, Any]]:
    return list_table("diagnoses", {"owner_id": user_id}, "created_at", False, None)


@app.post("/api/diagnoses")
def create_diagnosis(payload: dict[str, Any]) -> dict[str, Any]:
    return save_record("diagnoses", payload)


@app.get("/api/government-schemes")
def get_government_schemes() -> list[dict[str, Any]]:
    return list_table("government_schemes", {}, "scheme_name", True, None)


@app.get("/api/crop-encyclopedia")
def get_crop_encyclopedia() -> list[dict[str, Any]]:
    return list_table("crop_encyclopedia", {}, "name", True, None)


@app.get("/api/farm-mapping")
def get_farm_mapping(user_id: str) -> list[dict[str, Any]]:
    return list_table("farm_mapping", {"owner_id": user_id}, "grid_position", True, None)


@app.post("/api/diagnose")
def diagnose(payload: DiagnoseRequest) -> DiagnoseResponse:
    return diagnose_from_symptoms(payload)


@app.post("/api/crop-plan/recommendations")
def crop_plan_recommendations(payload: dict[str, Any]) -> dict[str, Any]:
    season = str(payload.get("season", "")).lower()
    soil_type = str(payload.get("soil_type", "")).lower()
    available_space = float(payload.get("available_space") or 0)
    recommendations = []
    if season in {"spring", "summer"} and "loam" in soil_type:
        recommendations.append({"name": "Tomatoes", "description": "Great for beginners, productive and versatile", "expected_yield_per_sqm": 5, "care_difficulty": "Easy"})
        recommendations.append({"name": "Bell Peppers", "description": "Colorful and nutritious, moderate care needed", "expected_yield_per_sqm": 4, "care_difficulty": "Medium"})
    if available_space < 50:
        recommendations.append({"name": "Herbs (Basil, Mint)", "description": "Aromatic herbs for cooking, require minimal care", "expected_yield_per_sqm": 2, "care_difficulty": "Easy"})
    recommendations.append({"name": "Lettuce", "description": "Fast-growing leafy green, perfect for small spaces", "expected_yield_per_sqm": 3, "care_difficulty": "Easy"})
    if not recommendations:
        recommendations.append({"name": "Zucchini", "description": "Prolific producer, grows well in warm seasons", "expected_yield_per_sqm": 6, "care_difficulty": "Medium"})
    return {"recommended_crops": recommendations}
