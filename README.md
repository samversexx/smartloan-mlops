\# End-to-End Loan Prediction MLOps Platform



An MLOps project that predicts loan approval using supervised machine-learning models and demonstrates experiment tracking, API deployment, Docker, testing, and CI.



\## Features



\- Data preprocessing with missing-value handling

\- Model comparison: Logistic Regression, Decision Tree, and Random Forest

\- MLflow experiment tracking

\- FastAPI prediction API

\- Dockerized API deployment

\- Automated API tests with pytest

\- GitHub Actions CI pipeline



\## Project Architecture



```text

Raw Dataset

&#x20;   ↓

Preprocessing

&#x20;   ↓

Model Training and Evaluation

&#x20;   ↓

MLflow Experiment Tracking

&#x20;   ↓

Saved Best Model

&#x20;   ↓

FastAPI Prediction API

&#x20;   ↓

Docker Container

&#x20;   ↓

GitHub Actions CI



Project Structure:-

loan-prediction-mlops/
├── data/
├── src/
├── models/
├── tests/
├── .github/workflows/
├── Dockerfile
├── requirements.txt
└── README.md
