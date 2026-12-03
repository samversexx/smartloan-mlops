from pathlib import Path

import pandas as pd
from sklearn.impute import SimpleImputer


# Find the main project folder automatically
PROJECT_ROOT = Path(__file__).resolve().parents[1]

RAW_DATA_PATH = PROJECT_ROOT / "data" / "raw" / "loan_approval.csv"
PROCESSED_DATA_PATH = PROJECT_ROOT / "data" / "processed" / "loan_approval_processed.csv"


def preprocess_data():
    """Load raw data, clean it, and save a processed version."""

    # 1. Read the original dataset
    df = pd.read_csv(RAW_DATA_PATH)

    # 2. Remove ID column because it does not help prediction
    df = df.drop(columns=["Loan_ID"])

    # 3. Convert target labels: Y -> 1, N -> 0
    df["Loan_Status"] = df["Loan_Status"].map({"Y": 1, "N": 0})

    # 4. Separate columns by type
    numeric_columns = df.select_dtypes(include=["int64", "float64"]).columns.tolist()
    numeric_columns.remove("Loan_Status")

    categorical_columns = df.select_dtypes(include=["object", "string"]).columns.tolist()

    # 5. Fill missing numeric values with each column's median
    numeric_imputer = SimpleImputer(strategy="median")
    df[numeric_columns] = numeric_imputer.fit_transform(df[numeric_columns])

    # 6. Fill missing categorical values with the most common value
    categorical_imputer = SimpleImputer(strategy="most_frequent")
    df[categorical_columns] = categorical_imputer.fit_transform(df[categorical_columns])

    # 7. Save cleaned data without changing the raw dataset
    PROCESSED_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(PROCESSED_DATA_PATH, index=False)

    print("Preprocessing completed successfully.")
    print(f"Processed file saved to: {PROCESSED_DATA_PATH}")
    print(f"Processed dataset shape: {df.shape}")
    print("\nMissing values after preprocessing:")
    print(df.isnull().sum())


if __name__ == "__main__":
    preprocess_data()