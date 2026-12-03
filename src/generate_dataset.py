from pathlib import Path
import math

import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
RAW_DATA_PATH = PROJECT_ROOT / "data" / "raw" / "loan_approval.csv"


def _monthly_emi(loan_amount_k: float, term_months: float, annual_rate: float = 0.085) -> float:
    principal = loan_amount_k * 1000.0
    r = annual_rate / 12.0
    n = max(float(term_months), 1.0)
    factor = math.pow(1.0 + r, n)
    return principal * r * factor / (factor - 1.0)


def generate_dataset(n_rows: int = 5000, seed: int = 42) -> Path:
    """Generate a realistic, wide-range raw loan approval dataset."""
    rng = np.random.default_rng(seed)

    genders = rng.choice(["Male", "Female"], size=n_rows, p=[0.74, 0.26])
    married = rng.choice(["Yes", "No"], size=n_rows, p=[0.64, 0.36])
    dependents = rng.choice(["0", "1", "2", "3+"], size=n_rows, p=[0.54, 0.18, 0.18, 0.10])
    education = rng.choice(["Graduate", "Not Graduate"], size=n_rows, p=[0.76, 0.24])
    self_employed = rng.choice(["No", "Yes"], size=n_rows, p=[0.83, 0.17])
    property_area = rng.choice(["Urban", "Semiurban", "Rural"], size=n_rows, p=[0.35, 0.38, 0.27])
    credit_history = rng.choice([1.0, 0.0], size=n_rows, p=[0.81, 0.19])

    # Diverse monthly income tiers ($700 to $85,000) so model generalizes across wide ranges
    tier = rng.choice(["low", "mid", "high", "exec"], size=n_rows, p=[0.22, 0.48, 0.22, 0.08])
    applicant_income = np.empty(n_rows, dtype=float)
    for i, t in enumerate(tier):
        if t == "low":
            applicant_income[i] = rng.uniform(750, 2600)
        elif t == "mid":
            applicant_income[i] = rng.uniform(2600, 7500)
        elif t == "high":
            applicant_income[i] = rng.uniform(7500, 20000)
        else:
            applicant_income[i] = rng.uniform(20000, 80000)
    applicant_income = np.round(applicant_income, 0)

    # Co-applicant income: ~42% zero, remaining proportional or independent
    has_coapp = rng.random(n_rows) < 0.58
    coapplicant_income = np.where(
        has_coapp,
        np.round(rng.uniform(500, 14000, size=n_rows) * np.where(tier == "exec", 1.8, 1.0), 0),
        0.0,
    )

    terms = rng.choice([120.0, 180.0, 240.0, 300.0, 360.0, 480.0], size=n_rows, p=[0.06, 0.14, 0.12, 0.08, 0.55, 0.05])

    # Mix affordable loans and stretched/over-leveraged loans so boundaries are well-learned
    total_income = applicant_income + coapplicant_income
    leverage_profile = rng.choice(
        ["conservative", "standard", "stretched", "overleveraged", "extreme"],
        size=n_rows,
        p=[0.28, 0.38, 0.16, 0.12, 0.06],
    )
    loan_amount = np.empty(n_rows, dtype=float)
    for i in range(n_rows):
        inc = total_income[i]
        # Scale target loan around income * multiplier
        if leverage_profile[i] == "conservative":
            target_emi_ratio = rng.uniform(0.08, 0.22)
        elif leverage_profile[i] == "standard":
            target_emi_ratio = rng.uniform(0.20, 0.36)
        elif leverage_profile[i] == "stretched":
            target_emi_ratio = rng.uniform(0.36, 0.55)
        elif leverage_profile[i] == "overleveraged":
            target_emi_ratio = rng.uniform(0.55, 1.35)
        else:
            target_emi_ratio = rng.uniform(1.35, 5.50)

        r = 0.085 / 12.0
        n = terms[i]
        factor = math.pow(1.0 + r, n)
        principal = (target_emi_ratio * inc) * (factor - 1.0) / (r * factor)
        loan_amount[i] = max(15.0, min(2500.0, round(principal / 1000.0, 0)))

    # Realistic underwriting log-odds ground truth
    loan_status = []
    for i in range(n_rows):
        emi = _monthly_emi(loan_amount[i], terms[i])
        eff_income = applicant_income[i] + 0.85 * coapplicant_income[i]
        emi_ratio = emi / max(eff_income, 1.0)

        score = 0.35
        # Credit history is strongest driver (~80% approval if 1, ~8% if 0)
        score += 1.65 if credit_history[i] == 1.0 else -3.85
        # Affordability (EMI-to-income)
        if emi_ratio <= 0.25:
            score += 1.15
        elif emi_ratio <= 0.38:
            score += 0.50
        elif emi_ratio <= 0.48:
            score -= 0.75
        else:
            score -= min(8.0, 3.2 + 3.5 * (emi_ratio - 0.48))

        # Income buffer
        score += 0.35 * math.log1p(eff_income / 3000.0)
        # Demographic & property signals
        if property_area[i] == "Semiurban":
            score += 0.42
        elif property_area[i] == "Urban":
            score += 0.18
        else:
            score -= 0.15

        if education[i] == "Graduate":
            score += 0.25
        if married[i] == "Yes":
            score += 0.20
        if self_employed[i] == "Yes":
            score -= 0.18
        if dependents[i] == "3+":
            score -= 0.18

        # Realistic stochastic noise
        score += rng.normal(0.0, 0.38)
        prob = 1.0 / (1.0 + math.exp(-score))
        loan_status.append("Y" if rng.random() < prob else "N")

    df = pd.DataFrame(
        {
            "Loan_ID": [f"LP{100001 + i}" for i in range(n_rows)],
            "Gender": genders,
            "Married": married,
            "Dependents": dependents,
            "Education": education,
            "Self_Employed": self_employed,
            "ApplicantIncome": applicant_income,
            "CoapplicantIncome": coapplicant_income,
            "LoanAmount": loan_amount,
            "Loan_Amount_Term": terms,
            "Credit_History": credit_history,
            "Property_Area": property_area,
            "Loan_Status": loan_status,
        }
    )

    # Inject ~2.5% missing values into raw data so data_preprocessing.py exercises imputation
    for col in ["Gender", "Married", "Dependents", "Self_Employed", "LoanAmount", "Loan_Amount_Term", "Credit_History"]:
        mask = rng.random(n_rows) < 0.025
        df.loc[mask, col] = np.nan

    RAW_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(RAW_DATA_PATH, index=False)
    print(f"Generated raw dataset with {len(df)} rows at {RAW_DATA_PATH}")
    return RAW_DATA_PATH


if __name__ == "__main__":
    generate_dataset()
