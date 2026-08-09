from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = PROJECT_ROOT / "models" / "best_model.joblib"

# Load the trained pipeline once when the API starts
model = joblib.load(MODEL_PATH)

app = FastAPI(
    title="Loan Approval Prediction API",
    description="Predicts whether a loan application is likely to be approved.",
    version="1.0.0",
)


class LoanApplication(BaseModel):
    Gender: str
    Married: str
    Dependents: str
    Education: str
    Self_Employed: str
    ApplicantIncome: float
    CoapplicantIncome: float
    LoanAmount: float
    Loan_Amount_Term: float
    Credit_History: float
    Property_Area: str


@app.get("/health")
def health_check():
    """Confirm that the API and model are available."""
    return {"status": "healthy", "model_loaded": True}


@app.post("/predict")
def predict_loan_approval(application: LoanApplication):
    """Predict loan approval from applicant details."""

    # Convert the incoming JSON data into a one-row table
    input_data = pd.DataFrame([application.model_dump()])

    prediction = int(model.predict(input_data)[0])
    approval_probability = float(model.predict_proba(input_data)[0][1])

    return {
        "loan_approved": bool(prediction),
        "prediction": "Approved" if prediction == 1 else "Not Approved",
        "approval_probability": round(approval_probability, 4),
    }