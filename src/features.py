import numpy as np
import pandas as pd

NUMERIC_FEATURES = [
    "ApplicantIncome",
    "CoapplicantIncome",
    "LoanAmount",
    "Loan_Amount_Term",
    "Credit_History",
    "TotalIncome",
    "LogTotalIncome",
    "EstimatedMonthlyEMI",
    "EMIToIncomeRatio",
]

CATEGORICAL_FEATURES = [
    "Gender",
    "Married",
    "Dependents",
    "Education",
    "Self_Employed",
    "Property_Area",
]


def add_financial_features(df: pd.DataFrame) -> pd.DataFrame:
    """Derive scale-invariant underwriting ratios from raw loan application fields."""
    out = df.copy()
    app_inc = pd.to_numeric(out["ApplicantIncome"], errors="coerce").fillna(0.0).clip(lower=1.0)
    co_inc = pd.to_numeric(out["CoapplicantIncome"], errors="coerce").fillna(0.0).clip(lower=0.0)
    loan_k = pd.to_numeric(out["LoanAmount"], errors="coerce").fillna(100.0).clip(lower=1.0)
    term = pd.to_numeric(out["Loan_Amount_Term"], errors="coerce").fillna(360.0).clip(lower=1.0)

    total_income = app_inc + co_inc
    principal = loan_k * 1000.0
    monthly_rate = 0.085 / 12.0
    factor = np.power(1.0 + monthly_rate, term)
    emi = principal * monthly_rate * factor / np.maximum(factor - 1.0, 1e-6)

    out["TotalIncome"] = total_income
    out["LogTotalIncome"] = np.log1p(total_income)
    out["EstimatedMonthlyEMI"] = emi
    out["EMIToIncomeRatio"] = (emi / total_income).clip(upper=5.0)
    return out
