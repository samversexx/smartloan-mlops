import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB_PATH = PROJECT_ROOT / "data" / "smartloan.db"


def get_db_path() -> Path:
    env_path = os.environ.get("SMARTLOAN_DB_PATH")
    if env_path:
        return Path(env_path)
    return DEFAULT_DB_PATH


@contextmanager
def get_connection():
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    """Initialize SQLite schema for persisted loan predictions."""
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS predictions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                applicant_name TEXT,
                notes TEXT,
                gender TEXT NOT NULL,
                married TEXT NOT NULL,
                dependents TEXT NOT NULL,
                education TEXT NOT NULL,
                self_employed TEXT NOT NULL,
                applicant_income REAL NOT NULL,
                coapplicant_income REAL NOT NULL,
                loan_amount REAL NOT NULL,
                loan_amount_term REAL NOT NULL,
                credit_history REAL NOT NULL,
                property_area TEXT NOT NULL,
                loan_approved INTEGER NOT NULL,
                prediction TEXT NOT NULL,
                approval_probability REAL NOT NULL,
                risk_tier TEXT NOT NULL,
                monthly_emi REAL NOT NULL,
                total_income REAL NOT NULL,
                emi_to_income_ratio REAL NOT NULL,
                model_name TEXT NOT NULL,
                feature_impacts_json TEXT NOT NULL,
                recommendations_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_predictions_created_at ON predictions(created_at DESC)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_predictions_approved ON predictions(loan_approved)"
        )


def _row_to_record(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "applicant_name": row["applicant_name"],
        "notes": row["notes"],
        "Gender": row["gender"],
        "Married": row["married"],
        "Dependents": row["dependents"],
        "Education": row["education"],
        "Self_Employed": row["self_employed"],
        "ApplicantIncome": row["applicant_income"],
        "CoapplicantIncome": row["coapplicant_income"],
        "LoanAmount": row["loan_amount"],
        "Loan_Amount_Term": row["loan_amount_term"],
        "Credit_History": row["credit_history"],
        "Property_Area": row["property_area"],
        "loan_approved": bool(row["loan_approved"]),
        "prediction": row["prediction"],
        "approval_probability": row["approval_probability"],
        "risk_tier": row["risk_tier"],
        "monthly_emi": row["monthly_emi"],
        "total_income": row["total_income"],
        "emi_to_income_ratio": row["emi_to_income_ratio"],
        "model_name": row["model_name"],
        "feature_impacts": json.loads(row["feature_impacts_json"]),
        "recommendations": json.loads(row["recommendations_json"]),
        "created_at": row["created_at"],
    }


def save_prediction(payload: dict[str, Any], scored: dict[str, Any]) -> dict[str, Any]:
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO predictions (
                applicant_name, notes,
                gender, married, dependents, education, self_employed,
                applicant_income, coapplicant_income, loan_amount,
                loan_amount_term, credit_history, property_area,
                loan_approved, prediction, approval_probability, risk_tier,
                monthly_emi, total_income, emi_to_income_ratio,
                model_name, feature_impacts_json, recommendations_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.get("applicant_name"),
                payload.get("notes"),
                payload["Gender"],
                payload["Married"],
                payload["Dependents"],
                payload["Education"],
                payload["Self_Employed"],
                float(payload["ApplicantIncome"]),
                float(payload["CoapplicantIncome"]),
                float(payload["LoanAmount"]),
                float(payload["Loan_Amount_Term"]),
                float(payload["Credit_History"]),
                payload["Property_Area"],
                int(scored["loan_approved"]),
                scored["prediction"],
                float(scored["approval_probability"]),
                scored["risk_tier"],
                float(scored["monthly_emi"]),
                float(scored["total_income"]),
                float(scored["emi_to_income_ratio"]),
                scored["model_name"],
                json.dumps(scored["feature_impacts"]),
                json.dumps(scored["recommendations"]),
                created_at,
            ),
        )
        new_id = cursor.lastrowid
        row = conn.execute("SELECT * FROM predictions WHERE id = ?", (new_id,)).fetchone()
    return _row_to_record(row)


def list_predictions(
    status: str | None = None,
    search: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[dict[str, Any]], int]:
    clauses: list[str] = []
    params: list[Any] = []

    if status == "approved":
        clauses.append("loan_approved = 1")
    elif status == "rejected":
        clauses.append("loan_approved = 0")

    if search and search.strip():
        term = f"%{search.strip()}%"
        clauses.append(
            "(COALESCE(applicant_name, '') LIKE ? OR property_area LIKE ? OR education LIKE ? OR risk_tier LIKE ?)"
        )
        params.extend([term, term, term, term])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    with get_connection() as conn:
        total = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM predictions {where_sql}",
            params,
        ).fetchone()["cnt"]

        rows = conn.execute(
            f"SELECT * FROM predictions {where_sql} ORDER BY id DESC LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()

    return [_row_to_record(row) for row in rows], int(total)


def get_prediction(prediction_id: int) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM predictions WHERE id = ?", (prediction_id,)).fetchone()
    return _row_to_record(row) if row else None


def delete_prediction(prediction_id: int) -> bool:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM predictions WHERE id = ?", (prediction_id,))
        return cursor.rowcount > 0


def clear_predictions() -> int:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM predictions")
        return int(cursor.rowcount)


def get_all_prediction_inputs() -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT applicant_income, coapplicant_income, loan_amount, loan_amount_term,
                   credit_history, property_area, loan_approved, approval_probability, risk_tier
            FROM predictions
            ORDER BY id DESC
            """
        ).fetchall()
    return [dict(row) for row in rows]
