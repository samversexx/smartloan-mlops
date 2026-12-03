import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Isolate test database before importing app
_TEST_DB_DIR = tempfile.mkdtemp(prefix="smartloan_test_")
os.environ["SMARTLOAN_DB_PATH"] = str(Path(_TEST_DB_DIR) / "test_smartloan.db")

from src.api import app  # noqa: E402
from src.database import clear_predictions, init_db  # noqa: E402

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_db():
    init_db()
    clear_predictions()
    yield
    clear_predictions()


def _sample_payload(**overrides):
    base = {
        "Gender": "Male",
        "Married": "Yes",
        "Dependents": "1",
        "Education": "Graduate",
        "Self_Employed": "No",
        "ApplicantIncome": 5000,
        "CoapplicantIncome": 0,
        "LoanAmount": 120,
        "Loan_Amount_Term": 360,
        "Credit_History": 1,
        "Property_Area": "Urban",
    }
    base.update(overrides)
    return base


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["model_loaded"] is True
    assert body["database_connected"] is True
    assert body["active_model"] in (
        "Logistic Regression",
        "Decision Tree",
        "Random Forest",
        "Gradient Boosting",
    )


def test_predict_endpoint():
    response = client.post("/predict", json=_sample_payload(applicant_name="Alice Carter"))

    assert response.status_code == 200
    result = response.json()
    assert "loan_approved" in result
    assert "approval_probability" in result
    assert result["prediction"] in ("Approved", "Not Approved")
    assert result["risk_tier"] in ("Low Risk", "Medium Risk", "High Risk")
    assert result["monthly_emi"] > 0
    assert result["total_income"] == 5000.0
    assert len(result["feature_impacts"]) == 11
    assert len(result["recommendations"]) >= 1
    assert result["applicant_name"] == "Alice Carter"


def test_predict_validation_rejects_invalid_values():
    bad_payload = _sample_payload(ApplicantIncome=-500, Credit_History=3)
    response = client.post("/predict", json=bad_payload)
    assert response.status_code == 422


def test_prediction_history_crud():
    r1 = client.post("/predict", json=_sample_payload(applicant_name="Good Credit", Credit_History=1))
    r2 = client.post("/predict", json=_sample_payload(applicant_name="No Credit", Credit_History=0))
    assert r1.status_code == 200
    assert r2.status_code == 200

    list_resp = client.get("/predictions")
    assert list_resp.status_code == 200
    data = list_resp.json()
    assert data["total"] == 2
    assert len(data["items"]) == 2

    approved_only = client.get("/predictions?status=approved").json()
    assert all(item["loan_approved"] for item in approved_only["items"])

    search_resp = client.get("/predictions?search=Good%20Credit").json()
    assert search_resp["total"] == 1
    assert search_resp["items"][0]["applicant_name"] == "Good Credit"

    record_id = r1.json()["id"]
    detail_resp = client.get(f"/predictions/{record_id}")
    assert detail_resp.status_code == 200
    assert detail_resp.json()["id"] == record_id

    del_resp = client.delete(f"/predictions/{record_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True
    assert client.get(f"/predictions/{record_id}").status_code == 404


def test_batch_json_and_csv_scoring():
    batch_resp = client.post(
        "/predict/batch",
        json={
            "applications": [
                _sample_payload(applicant_name="Row 1", Credit_History=1),
                _sample_payload(applicant_name="Row 2", Credit_History=0),
            ],
            "save_to_history": False,
        },
    )
    assert batch_resp.status_code == 200
    batch_data = batch_resp.json()
    assert batch_data["processed_count"] == 2
    assert batch_data["approved_count"] + batch_data["rejected_count"] == 2

    csv_text = (
        "applicant_name,Gender,Married,Dependents,Education,Self_Employed,"
        "ApplicantIncome,CoapplicantIncome,LoanAmount,Loan_Amount_Term,Credit_History,Property_Area\n"
        "Jane Doe,Female,Yes,0,Graduate,No,6500,1500,140,360,1,Semiurban\n"
        "Invalid Row,Female,Yes,0,Graduate,No,-100,0,140,360,1,Urban\n"
    )
    csv_resp = client.post("/predict/batch-csv", json={"csv_content": csv_text, "save_to_history": False})
    assert csv_resp.status_code == 200
    csv_data = csv_resp.json()
    assert csv_data["total_rows"] == 2
    assert csv_data["processed_count"] == 1
    assert csv_data["error_count"] == 1


def test_model_metrics_and_analytics_endpoints():
    client.post("/predict", json=_sample_payload(applicant_name="Analytics User"))

    metrics_resp = client.get("/models/metrics")
    assert metrics_resp.status_code == 200
    metrics = metrics_resp.json()
    assert metrics["active_model"] in (
        "Logistic Regression",
        "Decision Tree",
        "Random Forest",
        "Gradient Boosting",
    )
    assert len(metrics["models"]) >= 3
    assert len(metrics["global_feature_weights"]) > 0

    analytics_resp = client.get("/analytics/summary")
    assert analytics_resp.status_code == 200
    analytics = analytics_resp.json()
    assert analytics["live"]["total_predictions"] == 1
    assert analytics["dataset_benchmarks"]["available"] is True
    assert analytics["dataset_benchmarks"]["total_records"] == 5000
    assert len(analytics["drift_monitor"]) == 5


def test_income_affordability_and_csv_income_normalization():
    unaffordable = client.post(
        "/predict",
        json=_sample_payload(ApplicantIncome=500, CoapplicantIncome=0, LoanAmount=500, Credit_History=1),
    )
    assert unaffordable.status_code == 200
    u_data = unaffordable.json()
    assert u_data["loan_approved"] is False
    assert u_data["prediction"] == "Not Approved"
    assert u_data["risk_tier"] == "High Risk"

    csv_text = (
        "applicant_name,Gender,Married,Dependents,Education,Self_Employed,"
        "income,CoapplicantIncome,LoanAmount,Loan_Amount_Term,Credit_History,Property_Area\n"
        '"Formatted Income",Male,Yes,0,Graduate,No,"$6,500",,120,360,1,Urban\n'
    )
    csv_resp = client.post("/predict/batch-csv", json={"csv_content": csv_text, "save_to_history": False})
    assert csv_resp.status_code == 200
    row = csv_resp.json()["results"][0]
    assert row["ApplicantIncome"] == 6500.0
    assert row["CoapplicantIncome"] == 0.0
    assert row["total_income"] == 6500.0

