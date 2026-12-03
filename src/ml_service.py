import math
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

from src.schemas import LoanApplication

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = PROJECT_ROOT / "models" / "best_model.joblib"
METRICS_PATH = PROJECT_ROOT / "data" / "processed" / "model_metrics.csv"
PROCESSED_DATA_PATH = PROJECT_ROOT / "data" / "processed" / "loan_approval_processed.csv"

FEATURE_COLUMNS = [
    "Gender",
    "Married",
    "Dependents",
    "Education",
    "Self_Employed",
    "ApplicantIncome",
    "CoapplicantIncome",
    "LoanAmount",
    "Loan_Amount_Term",
    "Credit_History",
    "Property_Area",
]

FEATURE_LABELS = {
    "Gender": "Gender",
    "Married": "Marital Status",
    "Dependents": "Dependents",
    "Education": "Education",
    "Self_Employed": "Self Employed",
    "ApplicantIncome": "Applicant Income",
    "CoapplicantIncome": "Co-applicant Income",
    "LoanAmount": "Loan Amount ($k)",
    "Loan_Amount_Term": "Loan Term (mo)",
    "Credit_History": "Credit History",
    "Property_Area": "Property Area",
}

ANNUAL_INTEREST_RATE = 0.085  # 8.5% indicative annual rate for EMI estimation


class LoanMLService:
    """Wraps the trained scikit-learn pipeline, explainability, and MLOps analytics."""

    def __init__(self) -> None:
        self.model = joblib.load(MODEL_PATH)
        self.model_name = self._detect_model_name()
        self.dataset_df = self._load_dataset()
        self.metrics_df = self._load_metrics()
        self.baseline_row = self._build_baseline_row()

    def _detect_model_name(self) -> str:
        estimator = self.model.named_steps.get("model", self.model)
        cls_name = estimator.__class__.__name__
        mapping = {
            "LogisticRegression": "Logistic Regression",
            "DecisionTreeClassifier": "Decision Tree",
            "RandomForestClassifier": "Random Forest",
            "GradientBoostingClassifier": "Gradient Boosting",
        }
        return mapping.get(cls_name, cls_name)

    def _build_baseline_row(self) -> dict[str, Any]:
        if self.dataset_df is None or self.dataset_df.empty:
            return {
                "Gender": "Male",
                "Married": "Yes",
                "Dependents": "0",
                "Education": "Graduate",
                "Self_Employed": "No",
                "ApplicantIncome": 4500.0,
                "CoapplicantIncome": 0.0,
                "LoanAmount": 120.0,
                "Loan_Amount_Term": 360.0,
                "Credit_History": 1.0,
                "Property_Area": "Semiurban",
            }
        baseline: dict[str, Any] = {}
        for col in FEATURE_COLUMNS:
            series = self.dataset_df[col]
            if pd.api.types.is_numeric_dtype(series):
                baseline[col] = float(series.median())
            else:
                baseline[col] = str(series.mode().iloc[0])
        return baseline

    def _load_dataset(self) -> pd.DataFrame | None:
        if PROCESSED_DATA_PATH.exists():
            return pd.read_csv(PROCESSED_DATA_PATH)
        return None

    def _load_metrics(self) -> pd.DataFrame | None:
        if METRICS_PATH.exists():
            return pd.read_csv(METRICS_PATH)
        return None

    @staticmethod
    def calculate_emi(loan_amount_thousands: float, term_months: float) -> float:
        principal = loan_amount_thousands * 1000.0
        monthly_rate = ANNUAL_INTEREST_RATE / 12.0
        n = max(float(term_months), 1.0)
        if monthly_rate == 0:
            return round(principal / n, 2)
        factor = math.pow(1.0 + monthly_rate, n)
        emi = principal * monthly_rate * factor / (factor - 1.0)
        return round(emi, 2)

    @staticmethod
    def classify_risk(probability: float) -> str:
        if probability >= 0.75:
            return "Low Risk"
        if probability >= 0.50:
            return "Medium Risk"
        return "High Risk"

    @staticmethod
    def _prob_to_log_odds(prob: float) -> float:
        clamped = min(max(prob, 1e-6), 1.0 - 1e-6)
        return math.log(clamped / (1.0 - clamped))

    def _compute_feature_impacts(
        self, input_df: pd.DataFrame, payload: dict[str, Any], current_prob: float
    ) -> list[dict[str, Any]]:
        """Compute signed log-odds impact per input feature via counterfactual substitution."""
        current_log_odds = self._prob_to_log_odds(current_prob)
        base_row = {col: payload[col] for col in FEATURE_COLUMNS}

        counterfactual_rows = []
        for col in FEATURE_COLUMNS:
            cf = dict(base_row)
            cf[col] = self.baseline_row[col]
            counterfactual_rows.append(cf)

        cf_df = pd.DataFrame(counterfactual_rows)
        cf_probs = self.model.predict_proba(cf_df)[:, 1]

        impacts = []
        for col, cf_prob in zip(FEATURE_COLUMNS, cf_probs):
            score = current_log_odds - self._prob_to_log_odds(float(cf_prob))
            rounded = round(score, 4)
            direction = "positive" if rounded > 0.005 else "negative" if rounded < -0.005 else "neutral"
            val = payload[col]
            display_val: str | float = (
                "Meets Guidelines (1)" if col == "Credit_History" and float(val) == 1.0
                else "No History / Missed (0)" if col == "Credit_History" and float(val) == 0.0
                else val
            )
            impacts.append(
                {
                    "feature": col,
                    "label": FEATURE_LABELS.get(col, col),
                    "value": display_val,
                    "impact": rounded,
                    "direction": direction,
                }
            )

        impacts.sort(key=lambda item: abs(item["impact"]), reverse=True)
        return impacts

    @staticmethod
    def _build_recommendations(
        payload: dict[str, Any],
        approval_probability: float,
        emi_to_income_ratio: float,
    ) -> list[str]:
        recs: list[str] = []

        if float(payload["Credit_History"]) == 0.0:
            recs.append(
                "Credit history is flagged as non-compliant (0). Resolving past delinquencies or adding a credit-worthy guarantor strongly improves approval odds."
            )
        if emi_to_income_ratio > 0.45:
            recs.append(
                f"Estimated EMI consumes {emi_to_income_ratio * 100:.1f}% of monthly income. Consider lowering the requested principal or extending the term."
            )
        elif emi_to_income_ratio <= 0.30:
            recs.append(
                f"Healthy debt service ratio: estimated EMI is only {emi_to_income_ratio * 100:.1f}% of combined monthly income."
            )

        if float(payload["CoapplicantIncome"]) == 0.0 and approval_probability < 0.70:
            recs.append(
                "Adding a co-applicant with steady income can reduce lender risk exposure for borderline applications."
            )

        if approval_probability >= 0.75:
            recs.append(
                "Strong underwriting profile — eligible for standard automated approval workflow."
            )
        elif approval_probability >= 0.50:
            recs.append(
                "Moderate confidence score — recommend manual income verification before final sanction."
            )
        elif not recs:
            recs.append(
                "Profile falls below automated underwriting threshold; review debt obligations and collateral options."
            )

        return recs

    def predict_one(self, application: LoanApplication) -> dict[str, Any]:
        payload = application.model_dump()
        model_input = {col: payload[col] for col in FEATURE_COLUMNS}
        input_df = pd.DataFrame([model_input])

        prob = float(self.model.predict_proba(input_df)[0][1])
        pred = 1 if prob >= 0.5 else 0

        total_income = round(float(payload["ApplicantIncome"]) + float(payload["CoapplicantIncome"]), 2)
        monthly_emi = self.calculate_emi(float(payload["LoanAmount"]), float(payload["Loan_Amount_Term"]))
        emi_ratio = round(monthly_emi / max(total_income, 1.0), 4)

        impacts = self._compute_feature_impacts(input_df, payload, prob)

        return {
            "loan_approved": bool(pred),
            "prediction": "Approved" if pred == 1 else "Not Approved",
            "approval_probability": round(prob, 4),
            "risk_tier": self.classify_risk(prob),
            "monthly_emi": monthly_emi,
            "total_income": total_income,
            "emi_to_income_ratio": emi_ratio,
            "model_name": self.model_name,
            "feature_impacts": impacts,
            "recommendations": self._build_recommendations(payload, prob, emi_ratio),
        }

    def get_model_metrics(self) -> dict[str, Any]:
        models_list: list[dict[str, Any]] = []
        if self.metrics_df is not None:
            for row in self.metrics_df.to_dict(orient="records"):
                models_list.append(
                    {
                        "model": row["model"],
                        "accuracy": float(row["accuracy"]),
                        "f1_score": float(row["f1_score"]),
                        "is_active": row["model"] == self.model_name,
                    }
                )

        global_weights: list[dict[str, Any]] = []
        preprocessor = self.model.named_steps.get("preprocessor")
        estimator = self.model.named_steps.get("model")
        if preprocessor is not None and estimator is not None:
            feat_names = preprocessor.get_feature_names_out()
            if hasattr(estimator, "coef_"):
                raw_weights = estimator.coef_[0]
            elif hasattr(estimator, "feature_importances_"):
                raw_weights = estimator.feature_importances_
            else:
                raw_weights = []

            for name, weight in zip(feat_names, raw_weights):
                clean_name = name.split("__", 1)[-1].replace("_", " ")
                global_weights.append(
                    {
                        "feature": clean_name,
                        "coefficient": round(float(weight), 4),
                        "abs_coefficient": round(abs(float(weight)), 4),
                    }
                )
            global_weights.sort(key=lambda x: x["abs_coefficient"], reverse=True)

        return {
            "active_model": self.model_name,
            "models": models_list,
            "global_feature_weights": global_weights[:12],
        }

    def get_dataset_benchmarks(self) -> dict[str, Any]:
        if self.dataset_df is None:
            return {"available": False}

        df = self.dataset_df

        def group_rates(col: str) -> list[dict[str, Any]]:
            grouped = df.groupby(col)["Loan_Status"].agg(["count", "mean"]).reset_index()
            return [
                {
                    "group": str(row[col]),
                    "count": int(row["count"]),
                    "approval_rate": round(float(row["mean"]), 4),
                }
                for _, row in grouped.iterrows()
            ]

        return {
            "available": True,
            "total_records": int(len(df)),
            "overall_approval_rate": round(float(df["Loan_Status"].mean()), 4),
            "avg_applicant_income": round(float(df["ApplicantIncome"].mean()), 2),
            "avg_coapplicant_income": round(float(df["CoapplicantIncome"].mean()), 2),
            "avg_loan_amount": round(float(df["LoanAmount"].mean()), 2),
            "credit_history_compliance_rate": round(float(df["Credit_History"].mean()), 4),
            "urban_share": round(float((df["Property_Area"] == "Urban").mean()), 4),
            "by_credit_history": [
                {
                    "group": "Good Credit (1.0)" if item["group"] == "1.0" else "Poor Credit (0.0)",
                    "count": item["count"],
                    "approval_rate": item["approval_rate"],
                }
                for item in group_rates("Credit_History")
            ],
            "by_property_area": group_rates("Property_Area"),
            "by_education": group_rates("Education"),
            "by_married": group_rates("Married"),
        }

    def compute_drift_metrics(self, live_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if self.dataset_df is None or not live_rows:
            return []

        live_df = pd.DataFrame(live_rows)
        ref = self.dataset_df

        checks = [
            ("Applicant Income ($/mo)", float(ref["ApplicantIncome"].mean()), float(live_df["applicant_income"].mean())),
            ("Co-applicant Income ($/mo)", float(ref["CoapplicantIncome"].mean()), float(live_df["coapplicant_income"].mean())),
            ("Loan Amount ($k)", float(ref["LoanAmount"].mean()), float(live_df["loan_amount"].mean())),
            ("Credit History Rate", float(ref["Credit_History"].mean()), float(live_df["credit_history"].mean())),
            ("Urban Property Share", float((ref["Property_Area"] == "Urban").mean()), float((live_df["property_area"] == "Urban").mean())),
        ]

        drift_items = []
        for label, ref_val, live_val in checks:
            pct_shift = ((live_val - ref_val) / ref_val * 100.0) if ref_val != 0 else 0.0
            abs_shift = abs(pct_shift)
            status = "Drifted" if abs_shift >= 25.0 else "Watch" if abs_shift >= 12.0 else "Normal"
            drift_items.append(
                {
                    "metric": label,
                    "reference_mean": round(ref_val, 3),
                    "live_mean": round(live_val, 3),
                    "shift_percent": round(pct_shift, 2),
                    "status": status,
                }
            )
        return drift_items
