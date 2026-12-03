import csv
import io
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from src.database import (
    clear_predictions,
    delete_prediction,
    get_all_prediction_inputs,
    get_prediction,
    init_db,
    list_predictions,
    save_prediction,
)
from src.ml_service import LoanMLService
from src.schemas import (
    BatchCsvRequest,
    BatchPredictionRequest,
    BatchPredictionResponse,
    LoanApplication,
    PredictionListResponse,
    PredictionRecord,
    PredictionResponse,
)

PROJECT_ROOT = Path(__file__).resolve().parents[1]
FRONTEND_DIST_DIR = PROJECT_ROOT / "frontend" / "dist"

ml_service = LoanMLService()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="SmartLoan MLOps Platform API",
    description="End-to-end loan underwriting API with explainability, batch scoring, history persistence, and drift analytics.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure database is initialized even if TestClient or ASGI runner skips lifespan
init_db()


@app.get("/health")
def health_check() -> dict[str, Any]:
    """Confirm that the API, trained model, and SQLite database are available."""
    return {
        "status": "healthy",
        "model_loaded": ml_service.model is not None,
        "database_connected": True,
        "active_model": ml_service.model_name,
    }


@app.post("/predict", response_model=PredictionResponse)
def predict_loan_approval(application: LoanApplication) -> dict[str, Any]:
    """Predict loan approval, compute feature impacts, and persist the record."""
    scored = ml_service.predict_one(application)
    saved = save_prediction(application.model_dump(), scored)
    return saved


def _score_batch_items(
    applications: list[LoanApplication],
    save_to_history: bool = False,
) -> dict[str, Any]:
    results = []
    for idx, app_item in enumerate(applications, start=1):
        scored = ml_service.predict_one(app_item)
        if save_to_history:
            save_prediction(app_item.model_dump(), scored)
        results.append(
            {
                "row_index": idx,
                "applicant_name": app_item.applicant_name,
                "loan_approved": scored["loan_approved"],
                "prediction": scored["prediction"],
                "approval_probability": scored["approval_probability"],
                "risk_tier": scored["risk_tier"],
                "monthly_emi": scored["monthly_emi"],
                "emi_to_income_ratio": scored["emi_to_income_ratio"],
                "LoanAmount": app_item.LoanAmount,
                "ApplicantIncome": app_item.ApplicantIncome,
                "CoapplicantIncome": app_item.CoapplicantIncome,
                "total_income": scored["total_income"],
                "Credit_History": app_item.Credit_History,
                "Property_Area": app_item.Property_Area,
            }
        )

    processed = len(results)
    approved = sum(1 for r in results if r["loan_approved"])
    rejected = processed - approved
    avg_prob = sum(r["approval_probability"] for r in results) / processed if processed else 0.0
    avg_loan = sum(r["LoanAmount"] for r in results) / processed if processed else 0.0

    return {
        "total_rows": processed,
        "processed_count": processed,
        "error_count": 0,
        "approved_count": approved,
        "rejected_count": rejected,
        "approval_rate": round(approved / processed, 4) if processed else 0.0,
        "avg_probability": round(avg_prob, 4),
        "avg_loan_amount": round(avg_loan, 2),
        "results": results,
        "errors": [],
    }


@app.post("/predict/batch", response_model=BatchPredictionResponse)
def predict_batch(request: BatchPredictionRequest) -> dict[str, Any]:
    """Score a batch of loan applications provided as JSON."""
    return _score_batch_items(request.applications, save_to_history=request.save_to_history)


@app.post("/predict/batch-csv", response_model=BatchPredictionResponse)
async def predict_batch_csv(request: Request, save_to_history: bool = Query(default=False)) -> dict[str, Any]:
    """Score a batch of loan applications from CSV content (JSON {csv_content} or raw text/csv)."""
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        body = await request.json()
        parsed = BatchCsvRequest(**body)
        csv_text = parsed.csv_content
        save_flag = parsed.save_to_history or save_to_history
    else:
        raw_bytes = await request.body()
        csv_text = raw_bytes.decode("utf-8-sig")
        save_flag = save_to_history

    if not csv_text.strip():
        raise HTTPException(status_code=400, detail="CSV content is empty.")

    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV header row is missing.")

    valid_apps: list[tuple[int, LoanApplication]] = []
    errors: list[dict[str, Any]] = []
    total_rows = 0

    header_aliases = {
        "income": "ApplicantIncome",
        "applicant_income": "ApplicantIncome",
        "applicantincome": "ApplicantIncome",
        "coapplicant_income": "CoapplicantIncome",
        "coapplicantincome": "CoapplicantIncome",
        "loan_amount": "LoanAmount",
        "loanamount": "LoanAmount",
        "loan_amount_term": "Loan_Amount_Term",
        "credit_history": "Credit_History",
        "property_area": "Property_Area",
        "self_employed": "Self_Employed",
        "gender": "Gender",
        "married": "Married",
        "dependents": "Dependents",
        "education": "Education",
        "applicant_name": "applicant_name",
    }
    numeric_csv_fields = {
        "ApplicantIncome",
        "CoapplicantIncome",
        "LoanAmount",
        "Loan_Amount_Term",
        "Credit_History",
    }

    for row_idx, row in enumerate(reader, start=1):
        total_rows += 1
        if total_rows > 500:
            raise HTTPException(status_code=400, detail="Batch CSV limit is 500 rows per request.")
        cleaned: dict[str, Any] = {}
        for k, v in row.items():
            if k is None:
                continue
            key_clean = k.strip()
            canonical_key = header_aliases.get(key_clean.lower(), key_clean)
            val_clean = v.strip() if isinstance(v, str) else v
            if canonical_key in numeric_csv_fields and isinstance(val_clean, str):
                val_clean = val_clean.replace("$", "").replace(",", "").strip()
            cleaned[canonical_key] = val_clean

        if cleaned.get("CoapplicantIncome") in ("", None):
            cleaned["CoapplicantIncome"] = "0"
        if not cleaned.get("applicant_name"):
            cleaned["applicant_name"] = cleaned.pop("Loan_ID", None) or f"Applicant #{row_idx}"
        try:
            valid_apps.append((row_idx, LoanApplication(**cleaned)))
        except ValidationError as exc:
            first_err = exc.errors()[0]
            field = ".".join(str(part) for part in first_err.get("loc", []))
            errors.append({"row_index": row_idx, "error": f"{field}: {first_err.get('msg')}"})

    results = []
    for row_idx, app_item in valid_apps:
        scored = ml_service.predict_one(app_item)
        if save_flag:
            save_prediction(app_item.model_dump(), scored)
        results.append(
            {
                "row_index": row_idx,
                "applicant_name": app_item.applicant_name,
                "loan_approved": scored["loan_approved"],
                "prediction": scored["prediction"],
                "approval_probability": scored["approval_probability"],
                "risk_tier": scored["risk_tier"],
                "monthly_emi": scored["monthly_emi"],
                "emi_to_income_ratio": scored["emi_to_income_ratio"],
                "LoanAmount": app_item.LoanAmount,
                "ApplicantIncome": app_item.ApplicantIncome,
                "CoapplicantIncome": app_item.CoapplicantIncome,
                "total_income": scored["total_income"],
                "Credit_History": app_item.Credit_History,
                "Property_Area": app_item.Property_Area,
            }
        )

    processed = len(results)
    approved = sum(1 for r in results if r["loan_approved"])
    rejected = processed - approved
    avg_prob = sum(r["approval_probability"] for r in results) / processed if processed else 0.0
    avg_loan = sum(r["LoanAmount"] for r in results) / processed if processed else 0.0

    return {
        "total_rows": total_rows,
        "processed_count": processed,
        "error_count": len(errors),
        "approved_count": approved,
        "rejected_count": rejected,
        "approval_rate": round(approved / processed, 4) if processed else 0.0,
        "avg_probability": round(avg_prob, 4),
        "avg_loan_amount": round(avg_loan, 2),
        "results": results,
        "errors": errors,
    }


@app.get("/predictions", response_model=PredictionListResponse)
def get_prediction_history(
    status: str | None = Query(default=None, pattern="^(all|approved|rejected)$"),
    search: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """List persisted prediction history with optional status filter and search."""
    normalized_status = None if status in (None, "all") else status
    items, total = list_predictions(
        status=normalized_status,
        search=search,
        limit=limit,
        offset=offset,
    )
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@app.get("/predictions/{prediction_id}", response_model=PredictionRecord)
def get_prediction_detail(prediction_id: int) -> dict[str, Any]:
    record = get_prediction(prediction_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Prediction record not found.")
    return record


@app.delete("/predictions/{prediction_id}")
def remove_prediction(prediction_id: int) -> dict[str, Any]:
    deleted = delete_prediction(prediction_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Prediction record not found.")
    return {"deleted": True, "id": prediction_id}


@app.delete("/predictions")
def purge_predictions() -> dict[str, Any]:
    count = clear_predictions()
    return {"deleted_count": count}


@app.get("/models/metrics")
def get_models_metrics() -> dict[str, Any]:
    """Return offline model comparison metrics and active pipeline feature weights."""
    return ml_service.get_model_metrics()


@app.get("/analytics/summary")
def get_analytics_summary() -> dict[str, Any]:
    """Return live operational statistics, dataset benchmarks, and drift comparison."""
    live_rows = get_all_prediction_inputs()
    total_live = len(live_rows)
    approved_live = sum(1 for r in live_rows if r["loan_approved"] == 1)

    risk_breakdown = {
        "Low Risk": sum(1 for r in live_rows if r["risk_tier"] == "Low Risk"),
        "Medium Risk": sum(1 for r in live_rows if r["risk_tier"] == "Medium Risk"),
        "High Risk": sum(1 for r in live_rows if r["risk_tier"] == "High Risk"),
    }

    live_summary = {
        "total_predictions": total_live,
        "approved_count": approved_live,
        "rejected_count": total_live - approved_live,
        "approval_rate": round(approved_live / total_live, 4) if total_live else 0.0,
        "avg_probability": round(
            sum(r["approval_probability"] for r in live_rows) / total_live, 4
        )
        if total_live
        else 0.0,
        "avg_loan_amount": round(
            sum(r["loan_amount"] for r in live_rows) / total_live, 2
        )
        if total_live
        else 0.0,
        "risk_breakdown": risk_breakdown,
    }

    return {
        "live": live_summary,
        "dataset_benchmarks": ml_service.get_dataset_benchmarks(),
        "drift_monitor": ml_service.compute_drift_metrics(live_rows),
    }


if FRONTEND_DIST_DIR.exists():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST_DIR / "index.html"))
