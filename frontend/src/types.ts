export type Gender = 'Male' | 'Female'
export type YesNo = 'Yes' | 'No'
export type Dependents = '0' | '1' | '2' | '3+'
export type Education = 'Graduate' | 'Not Graduate'
export type PropertyArea = 'Urban' | 'Semiurban' | 'Rural'
export type RiskTier = 'Low Risk' | 'Medium Risk' | 'High Risk'

export interface LoanApplicationInput {
  applicant_name?: string
  notes?: string
  Gender: Gender
  Married: YesNo
  Dependents: Dependents
  Education: Education
  Self_Employed: YesNo
  ApplicantIncome: number
  CoapplicantIncome: number
  LoanAmount: number
  Loan_Amount_Term: number
  Credit_History: 0 | 1
  Property_Area: PropertyArea
}

export interface FeatureImpact {
  feature: string
  label: string
  value: string | number
  impact: number
  direction: 'positive' | 'negative' | 'neutral'
}

export interface PredictionResponse {
  id: number
  loan_approved: boolean
  prediction: 'Approved' | 'Not Approved'
  approval_probability: number
  risk_tier: RiskTier
  monthly_emi: number
  total_income: number
  emi_to_income_ratio: number
  model_name: string
  applicant_name?: string | null
  notes?: string | null
  feature_impacts: FeatureImpact[]
  recommendations: string[]
  created_at: string
}

export interface PredictionRecord extends PredictionResponse {
  Gender: Gender
  Married: YesNo
  Dependents: Dependents
  Education: Education
  Self_Employed: YesNo
  ApplicantIncome: number
  CoapplicantIncome: number
  LoanAmount: number
  Loan_Amount_Term: number
  Credit_History: number
  Property_Area: PropertyArea
}

export interface PredictionListResponse {
  items: PredictionRecord[]
  total: number
  limit: number
  offset: number
}

export interface BatchItemResult {
  row_index: number
  applicant_name?: string | null
  loan_approved: boolean
  prediction: 'Approved' | 'Not Approved'
  approval_probability: number
  risk_tier: RiskTier
  monthly_emi: number
  emi_to_income_ratio: number
  LoanAmount: number
  ApplicantIncome: number
  CoapplicantIncome: number
  total_income: number
  Credit_History: number
  Property_Area: string
}

export interface BatchRowError {
  row_index: number
  error: string
}

export interface BatchPredictionResponse {
  total_rows: number
  processed_count: number
  error_count: number
  approved_count: number
  rejected_count: number
  approval_rate: number
  avg_probability: number
  avg_loan_amount: number
  results: BatchItemResult[]
  errors: BatchRowError[]
}

export interface HealthResponse {
  status: string
  model_loaded: boolean
  database_connected: boolean
  active_model: string
}

export interface ModelMetricRow {
  model: string
  accuracy: number
  f1_score: number
  is_active: boolean
}

export interface GlobalWeight {
  feature: string
  coefficient: number
  abs_coefficient: number
}

export interface ModelMetricsResponse {
  active_model: string
  models: ModelMetricRow[]
  global_feature_weights: GlobalWeight[]
}

export interface GroupRate {
  group: string
  count: number
  approval_rate: number
}

export interface DriftMetric {
  metric: string
  reference_mean: number
  live_mean: number
  shift_percent: number
  status: 'Normal' | 'Watch' | 'Drifted'
}

export interface AnalyticsSummaryResponse {
  live: {
    total_predictions: number
    approved_count: number
    rejected_count: number
    approval_rate: number
    avg_probability: number
    avg_loan_amount: number
    risk_breakdown: Record<string, number>
  }
  dataset_benchmarks: {
    available: boolean
    total_records: number
    overall_approval_rate: number
    avg_applicant_income: number
    avg_coapplicant_income: number
    avg_loan_amount: number
    credit_history_compliance_rate: number
    urban_share: number
    by_credit_history: GroupRate[]
    by_property_area: GroupRate[]
    by_education: GroupRate[]
    by_married: GroupRate[]
  }
  drift_monitor: DriftMetric[]
}
