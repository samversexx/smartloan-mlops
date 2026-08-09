from pathlib import Path

import pandas as pd
from evidently import Report
from evidently.presets import DataDriftPreset

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = PROJECT_ROOT / "data" / "processed" / "loan_approval_processed.csv"
REPORT_PATH = PROJECT_ROOT / "reports" / "data_drift_report.html"


def create_drift_report():
    # Reference data represents the training-time input data.
    reference_data = pd.read_csv(DATA_PATH).drop(columns=["Loan_Status"])

    # In a real system, this is recent production input data.
    # Here we simulate changed incoming data to demonstrate drift monitoring.
    current_data = reference_data.sample(
        n=300,
        replace=True,
        random_state=42,
    ).copy()

    current_data["ApplicantIncome"] = current_data["ApplicantIncome"] * 1.8
    current_data["LoanAmount"] = current_data["LoanAmount"] * 1.3
    current_data["Property_Area"] = "Urban"

    report = Report([
        DataDriftPreset(),
    ])

    result = report.run(current_data, reference_data)

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    result.save_html(str(REPORT_PATH))

    print("Data-drift report created successfully.")
    print(f"Open this file in your browser: {REPORT_PATH}")


if __name__ == "__main__":
    create_drift_report()