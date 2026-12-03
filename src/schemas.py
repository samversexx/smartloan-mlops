from typing import Literal

from pydantic import BaseModel, Field, field_validator


class LoanApplication(BaseModel):
    """Input payload for a single loan approval prediction."""

    Gender: Literal["Male", "Female"]
    Married: Literal["Yes", "No"]
    Dependents: Literal["0", "1", "2", "3+"]
    Education: Literal["Graduate", "Not Graduate"]
    Self_Employed: Literal["Yes", "No"]
    ApplicantIncome: float = Field(..., gt=0, le=100_000_000)
    CoapplicantIncome: float = Field(..., ge=0, le=100_000_000)
    LoanAmount: float = Field(..., gt=0, le=1_000_000)
    Loan_Amount_Term: float = Field(..., gt=0, le=600)
    Credit_History: float = Field(..., ge=0, le=1)
    Property_Area: Literal["Urban", "Semiurban", "Rural"]
    applicant_name: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("Credit_History")
    @classmethod
    def validate_credit_history(cls, value: float) -> float:
        if value not in (0, 1, 0.0, 1.0):
            raise ValueError("Credit_History must be 0 or 1")
        return float(value)


class FeatureImpact(BaseModel):
    feature: str
    label: str
    value: str | float
    impact: float
    direction: Literal["positive", "negative", "neutral"]


class PredictionResponse(BaseModel):
    id: int
    loan_approved: bool
    prediction: Literal["Approved", "Not Approved"]
    approval_probability: float
    risk_tier: Literal["Low Risk", "Medium Risk", "High Risk"]
    monthly_emi: float
    total_income: float
    emi_to_income_ratio: float
    model_name: str
    applicant_name: str | None = None
    notes: str | None = None
    feature_impacts: list[FeatureImpact]
    recommendations: list[str]
    created_at: str


class PredictionRecord(PredictionResponse):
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


class PredictionListResponse(BaseModel):
    items: list[PredictionRecord]
    total: int
    limit: int
    offset: int


class BatchPredictionRequest(BaseModel):
    applications: list[LoanApplication] = Field(..., min_length=1, max_length=500)
    save_to_history: bool = False


class BatchCsvRequest(BaseModel):
    csv_content: str = Field(..., min_length=1)
    save_to_history: bool = False


class BatchItemResult(BaseModel):
    row_index: int
    applicant_name: str | None = None
    loan_approved: bool
    prediction: Literal["Approved", "Not Approved"]
    approval_probability: float
    risk_tier: Literal["Low Risk", "Medium Risk", "High Risk"]
    monthly_emi: float
    emi_to_income_ratio: float
    LoanAmount: float
    ApplicantIncome: float
    CoapplicantIncome: float
    total_income: float
    Credit_History: float
    Property_Area: str


class BatchRowError(BaseModel):
    row_index: int
    error: str


class BatchPredictionResponse(BaseModel):
    total_rows: int
    processed_count: int
    error_count: int
    approved_count: int
    rejected_count: int
    approval_rate: float
    avg_probability: float
    avg_loan_amount: float
    results: list[BatchItemResult]
    errors: list[BatchRowError]
