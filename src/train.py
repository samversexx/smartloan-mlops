from pathlib import Path

import joblib
import mlflow
import mlflow.sklearn
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = PROJECT_ROOT / "data" / "processed" / "loan_approval_processed.csv"
MODEL_PATH = PROJECT_ROOT / "models" / "best_model.joblib"
METRICS_PATH = PROJECT_ROOT / "data" / "processed" / "model_metrics.csv"

mlflow.set_tracking_uri("http://127.0.0.1:5000")
mlflow.set_experiment("loan-approval-training")


def train_models():
    df = pd.read_csv(DATA_PATH)

    X = df.drop(columns=["Loan_Status"])
    y = df["Loan_Status"]

    numeric_features = X.select_dtypes(include=["int64", "float64"]).columns.tolist()
    categorical_features = X.select_dtypes(include=["object", "string"]).columns.tolist()

    preprocessor = ColumnTransformer([
        ("numeric", StandardScaler(), numeric_features),
        ("categorical", OneHotEncoder(handle_unknown="ignore"), categorical_features),
    ])

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    models = {
        "Logistic Regression": LogisticRegression(max_iter=2000),
        "Decision Tree": DecisionTreeClassifier(max_depth=5, random_state=42),
        "Random Forest": RandomForestClassifier(
            n_estimators=200, max_depth=8, random_state=42
        ),
    }

    results = []
    best_pipeline = None
    best_name = ""
    best_f1 = -1

    for name, model in models.items():
        with mlflow.start_run(run_name=name.lower().replace(" ", "_")):
            pipeline = Pipeline([
                ("preprocessor", preprocessor),
                ("model", model),
            ])

            pipeline.fit(X_train, y_train)
            predictions = pipeline.predict(X_test)

            accuracy = accuracy_score(y_test, predictions)
            f1 = f1_score(y_test, predictions)

            mlflow.log_param("model_name", name)
            mlflow.log_params(model.get_params())
            mlflow.log_metric("accuracy", accuracy)
            mlflow.log_metric("f1_score", f1)
            mlflow.sklearn.log_model(pipeline, name="model")

            print(f"\n{name}")
            print(f"Accuracy: {accuracy:.4f}")
            print(f"F1 score: {f1:.4f}")

            results.append({
                "model": name,
                "accuracy": round(accuracy, 4),
                "f1_score": round(f1, 4),
            })

            if f1 > best_f1:
                best_f1 = f1
                best_name = name
                best_pipeline = pipeline

    pd.DataFrame(results).to_csv(METRICS_PATH, index=False)
    joblib.dump(best_pipeline, MODEL_PATH)

    print("\nTraining completed.")
    print(f"Best model: {best_name}")
    print(f"Best F1 score: {best_f1:.4f}")
    print(f"Saved model: {MODEL_PATH}")


if __name__ == "__main__":
    train_models()