# SmartLoan AI — End-to-End Loan Underwriting & MLOps Platform

A full-stack machine-learning loan underwriting platform built on **FastAPI**, **scikit-learn**, **SQLite**, **MLflow**, **Docker**, and **React + TypeScript**.

## Highlights

- **Animated Executive Dashboard** with live count-up KPIs, SVG approval donut chart, interactive cohort explorer, probability sparkline, live decision stream, and 1-click 5-applicant simulation
- **5,000-Row Underwriting Dataset** (`data/raw/loan_approval.csv` & `data/processed/loan_approval_processed.csv`) spanning wide income and loan ranges, paired with scale-invariant financial ratios (`TotalIncome`, `LogTotalIncome`, `EstimatedMonthlyEMI`, `EMIToIncomeRatio`)
- **4-Model MLOps Benchmark Pipeline** comparing **Random Forest** (active model, `89.20%` accuracy / `0.9158` F1), **Gradient Boosting**, **Logistic Regression**, and **Decision Tree** with local SQLite MLflow tracking
- **Explainable Predictions & Risk Guardrails** providing counterfactual log-odds feature impacts, indicative 8.5% p.a. monthly EMI estimates, debt-to-income ratios, risk tiers (`Low Risk`, `Medium Risk`, `High Risk`), and actionable recommendations
- **SQLite Audit Log & Batch CSV Scoring** supporting search, filtering, detail inspection, flexible CSV header/currency normalization, and scored CSV export
- **Live Feature Drift Monitor** comparing incoming production predictions against the 5,000-row training baseline

## Project Structure

```text
smartloan-mlops/
├── .github/workflows/ci.yml
├── data/
│   ├── raw/loan_approval.csv               # 5,000-row raw dataset
│   └── processed/
│       ├── loan_approval_processed.csv     # Imputed & cleaned 5,000-row dataset
│       └── model_metrics.csv               # Offline model comparison metrics
├── frontend/                               # React 18 + TypeScript + Vite SPA
│   ├── src/
│   │   ├── components/
│   │   │   ├── DashboardTab.tsx            # Animated executive dashboard
│   │   │   ├── UnderwriterTab.tsx          # Real-time loan scoring & explainability
│   │   │   ├── HistoryTab.tsx              # SQLite prediction audit log
│   │   │   ├── BatchTab.tsx                # Bulk CSV scoring & export
│   │   │   ├── AnalyticsTab.tsx            # Model leaderboard & live drift monitor
│   │   │   ├── FeatureImpactChart.tsx
│   │   │   └── ProbabilityGauge.tsx
│   │   ├── hooks/useAnimatedNumber.ts
│   │   ├── api.ts
│   │   ├── types.ts
│   │   ├── styles.css
│   │   └── App.tsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── models/
│   └── best_model.joblib                   # Active trained sklearn Pipeline
├── src/
│   ├── api.py                              # FastAPI application & SPA static serving
│   ├── database.py                         # SQLite persistence layer
│   ├── data_preprocessing.py               # Missing-value imputation script
│   ├── features.py                         # Scale-invariant financial ratio engineering
│   ├── generate_dataset.py                 # Reproducible 5,000-row dataset generator
│   ├── ml_service.py                       # Inference, counterfactual impacts & drift
│   ├── monitoring.py                       # Offline Evidently data-drift HTML report
│   ├── schemas.py                          # Pydantic v2 request/response contracts
│   └── train.py                            # 4-model training & MLflow logging
├── tests/
│   └── test_api.py                         # Automated pytest suite (7 integration tests)
├── Dockerfile                              # Multi-stage Node 22 + Python 3.11 build
├── SmartLoan_AI_Project_Presentation.pptx  # 10-slide project overview deck
├── requirements.txt
└── README.md
```

## API Endpoints

| Method & Path | Description |
| :--- | :--- |
| `GET /health` | Confirms API, loaded model, SQLite connection, and active model name |
| `POST /predict` | Scores a single application, computes EMI & counterfactual impacts, and persists to SQLite |
| `POST /predict/batch` | Scores up to 500 JSON loan applications with aggregate summary metrics |
| `POST /predict/batch-csv` | Parses CSV text (`{ csv_content }` or `text/csv`), normalizes income columns, and returns row results + validation errors |
| `GET /predictions` | Lists persisted prediction history with `status` (`all`/`approved`/`rejected`), `search`, `limit`, and `offset` |
| `GET /predictions/{id}` | Retrieves full application details and feature impacts for a saved record |
| `DELETE /predictions/{id}` | Deletes a single saved prediction record (`DELETE /predictions` clears history) |
| `GET /models/metrics` | Returns model comparison metrics (`model_metrics.csv`) and global feature importances/weights |
| `GET /analytics/summary` | Returns live SQLite summary, 5,000-row training benchmarks, and live drift comparison |

## Running Locally

### 1. Install Backend Dependencies

```bash
pip install -r requirements.txt
```

### 2. Build or Run the Frontend

**Production Single-Server Mode** (builds `frontend/dist` so FastAPI serves both the API and UI):

```bash
cd frontend
npm install
npm run build
cd ..
uvicorn src.api:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000` (UI) and `http://127.0.0.1:8000/docs` (Swagger API docs).

**Frontend Hot-Reload Development Mode** (proxies API calls to FastAPI on port `8000`):

```bash
# Terminal 1 (Backend)
uvicorn src.api:app --reload --host 127.0.0.1 --port 8000

# Terminal 2 (Frontend)
cd frontend
npm run dev
```

Open `http://localhost:5173`.

## Regenerating Data & Retraining Models

```bash
python -m src.generate_dataset
python -m src.data_preprocessing
python -m src.train
```

Training logs all 4 candidate models locally to `mlflow.db` (or `MLFLOW_TRACKING_URI` if configured) and saves the highest-F1 pipeline to `models/best_model.joblib`.

## Running Tests

```bash
python -m pytest -v
```

## Docker Deployment

```bash
docker build -t smartloan-ai .
docker run -p 8000:8000 smartloan-ai
```
