import { useMemo, useState } from 'react'
import { CheckCircle2, Sparkles, TrendingUp, XCircle } from 'lucide-react'
import { api } from '../api'
import type { LoanApplicationInput, PredictionResponse } from '../types'
import { FeatureImpactChart } from './FeatureImpactChart'
import { ProbabilityGauge } from './ProbabilityGauge'

interface UnderwriterTabProps {
  onPredictionSaved: () => void
}

const PRESETS: Record<string, LoanApplicationInput> = {
  prime: {
    applicant_name: 'Elena Vance',
    Gender: 'Female',
    Married: 'Yes',
    Dependents: '2',
    Education: 'Graduate',
    Self_Employed: 'No',
    ApplicantIncome: 7200,
    CoapplicantIncome: 2400,
    LoanAmount: 145,
    Loan_Amount_Term: 360,
    Credit_History: 1,
    Property_Area: 'Semiurban',
    notes: 'Salaried software architect, strong savings buffer.',
  },
  borderline: {
    applicant_name: 'Marcus Chen',
    Gender: 'Male',
    Married: 'No',
    Dependents: '1',
    Education: 'Not Graduate',
    Self_Employed: 'Yes',
    ApplicantIncome: 3400,
    CoapplicantIncome: 0,
    LoanAmount: 190,
    Loan_Amount_Term: 180,
    Credit_History: 1,
    Property_Area: 'Rural',
    notes: 'Self-employed contractor requesting shorter 15-year term.',
  },
  highRisk: {
    applicant_name: 'Devon Brooks',
    Gender: 'Male',
    Married: 'No',
    Dependents: '3+',
    Education: 'Not Graduate',
    Self_Employed: 'Yes',
    ApplicantIncome: 2400,
    CoapplicantIncome: 0,
    LoanAmount: 220,
    Loan_Amount_Term: 360,
    Credit_History: 0,
    Property_Area: 'Rural',
    notes: 'Prior delinquency flagged on bureau report.',
  },
}

function estimateMonthlyEmi(loanAmountThousands: number, termMonths: number): number {
  const principal = Math.max(0, loanAmountThousands) * 1000
  const r = 0.085 / 12
  const n = Math.max(1, termMonths)
  const factor = Math.pow(1 + r, n)
  return (principal * r * factor) / (factor - 1)
}

export function UnderwriterTab({ onPredictionSaved }: UnderwriterTabProps) {
  const [form, setForm] = useState<LoanApplicationInput>(PRESETS.prime)
  const [numericDrafts, setNumericDrafts] = useState({
    ApplicantIncome: String(PRESETS.prime.ApplicantIncome),
    CoapplicantIncome: String(PRESETS.prime.CoapplicantIncome),
    LoanAmount: String(PRESETS.prime.LoanAmount),
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<PredictionResponse | null>(null)

  const parsedApplicantIncome = Number(numericDrafts.ApplicantIncome) || 0
  const parsedCoapplicantIncome = Number(numericDrafts.CoapplicantIncome) || 0
  const parsedLoanAmount = Number(numericDrafts.LoanAmount) || 0

  const preview = useMemo(() => {
    const totalIncome = parsedApplicantIncome + parsedCoapplicantIncome
    const emi = estimateMonthlyEmi(parsedLoanAmount, Number(form.Loan_Amount_Term) || 360)
    const ratio = totalIncome > 0 ? (emi / totalIncome) * 100 : 0
    return { totalIncome, emi, ratio }
  }, [parsedApplicantIncome, parsedCoapplicantIncome, parsedLoanAmount, form.Loan_Amount_Term])

  const applyPreset = (preset: LoanApplicationInput) => {
    setForm(preset)
    setNumericDrafts({
      ApplicantIncome: String(preset.ApplicantIncome),
      CoapplicantIncome: String(preset.CoapplicantIncome),
      LoanAmount: String(preset.LoanAmount),
    })
  }

  const updateField = <K extends keyof LoanApplicationInput>(key: K, value: LoanApplicationInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const updateNumericDraft = (
    key: 'ApplicantIncome' | 'CoapplicantIncome' | 'LoanAmount',
    raw: string
  ) => {
    setNumericDrafts((prev) => ({ ...prev, [key]: raw }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (numericDrafts.ApplicantIncome.trim() === '' || parsedApplicantIncome <= 0) {
      setError('Applicant Monthly Income must be greater than 0.')
      return
    }
    if (parsedCoapplicantIncome < 0) {
      setError('Co-applicant Monthly Income cannot be negative.')
      return
    }
    if (numericDrafts.LoanAmount.trim() === '' || parsedLoanAmount <= 0) {
      setError('Loan Amount must be greater than 0.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const payload: LoanApplicationInput = {
        ...form,
        ApplicantIncome: parsedApplicantIncome,
        CoapplicantIncome: parsedCoapplicantIncome,
        LoanAmount: parsedLoanAmount,
      }
      const response = await api.predict(payload)
      setResult(response)
      onPredictionSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prediction failed')
    } finally {
      setLoading(false)
    }
  }

  const riskBadgeClass =
    result?.risk_tier === 'Low Risk'
      ? 'approved'
      : result?.risk_tier === 'Medium Risk'
        ? 'warning'
        : 'rejected'

  return (
    <div className="grid-2">
      {/* Left: Application Form */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Loan Application Underwriter</h2>
            <p className="card-subtitle">
              Score an applicant in real time and save the underwriting decision.
            </p>
          </div>
        </div>

        <div className="preset-row">
          <span className="preset-label">Quick Presets:</span>
          <button type="button" className="chip-btn" onClick={() => applyPreset(PRESETS.prime)}>
            Prime Borrower
          </button>
          <button type="button" className="chip-btn" onClick={() => applyPreset(PRESETS.borderline)}>
            Borderline Case
          </button>
          <button type="button" className="chip-btn" onClick={() => applyPreset(PRESETS.highRisk)}>
            High-Risk Profile
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="section-label">Applicant Profile</div>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="applicant_name">Applicant Name (Optional)</label>
              <input
                id="applicant_name"
                type="text"
                placeholder="e.g. Jordan Taylor"
                value={form.applicant_name ?? ''}
                onChange={(e) => updateField('applicant_name', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="gender">Gender</label>
              <select
                id="gender"
                value={form.Gender}
                onChange={(e) => updateField('Gender', e.target.value as LoanApplicationInput['Gender'])}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="married">Married</label>
              <select
                id="married"
                value={form.Married}
                onChange={(e) => updateField('Married', e.target.value as LoanApplicationInput['Married'])}
              >
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="dependents">Dependents</label>
              <select
                id="dependents"
                value={form.Dependents}
                onChange={(e) => updateField('Dependents', e.target.value as LoanApplicationInput['Dependents'])}
              >
                <option value="0">0</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3+">3+</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="education">Education</label>
              <select
                id="education"
                value={form.Education}
                onChange={(e) => updateField('Education', e.target.value as LoanApplicationInput['Education'])}
              >
                <option value="Graduate">Graduate</option>
                <option value="Not Graduate">Not Graduate</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="self_employed">Self Employed</label>
              <select
                id="self_employed"
                value={form.Self_Employed}
                onChange={(e) =>
                  updateField('Self_Employed', e.target.value as LoanApplicationInput['Self_Employed'])
                }
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="property_area">Property Area</label>
              <select
                id="property_area"
                value={form.Property_Area}
                onChange={(e) =>
                  updateField('Property_Area', e.target.value as LoanApplicationInput['Property_Area'])
                }
              >
                <option value="Urban">Urban</option>
                <option value="Semiurban">Semiurban</option>
                <option value="Rural">Rural</option>
              </select>
            </div>
          </div>

          <div className="section-label">Financials & Credit</div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="applicant_income">Applicant Monthly Income ($)</label>
              <input
                id="applicant_income"
                type="number"
                min={1}
                step="any"
                required
                placeholder="e.g. 5000"
                value={numericDrafts.ApplicantIncome}
                onChange={(e) => updateNumericDraft('ApplicantIncome', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="coapplicant_income">Co-applicant Monthly Income ($)</label>
              <input
                id="coapplicant_income"
                type="number"
                min={0}
                step="any"
                placeholder="0"
                value={numericDrafts.CoapplicantIncome}
                onChange={(e) => updateNumericDraft('CoapplicantIncome', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="loan_amount">Loan Amount ($ in thousands)</label>
              <input
                id="loan_amount"
                type="number"
                min={1}
                step="any"
                required
                placeholder="e.g. 120"
                value={numericDrafts.LoanAmount}
                onChange={(e) => updateNumericDraft('LoanAmount', e.target.value)}
              />
              <span className="field-hint">
                Principal: ${(parsedLoanAmount * 1000).toLocaleString()}
              </span>
            </div>

            <div className="field">
              <label htmlFor="loan_term">Loan Term (Months)</label>
              <select
                id="loan_term"
                value={form.Loan_Amount_Term}
                onChange={(e) => updateField('Loan_Amount_Term', Number(e.target.value))}
              >
                <option value={120}>120 months (10 yrs)</option>
                <option value={180}>180 months (15 yrs)</option>
                <option value={240}>240 months (20 yrs)</option>
                <option value={300}>300 months (25 yrs)</option>
                <option value={360}>360 months (30 yrs)</option>
                <option value={480}>480 months (40 yrs)</option>
              </select>
            </div>

            <div className="field full">
              <label htmlFor="credit_history">Credit History Meets Guidelines</label>
              <select
                id="credit_history"
                value={form.Credit_History}
                onChange={(e) => updateField('Credit_History', Number(e.target.value) as 0 | 1)}
              >
                <option value={1}>1 — Clean / Meets Credit Guidelines</option>
                <option value={0}>0 — No History / Missed Payments</option>
              </select>
            </div>

            <div className="field full">
              <label htmlFor="notes">Underwriter Notes (Optional)</label>
              <input
                id="notes"
                type="text"
                placeholder="Additional context for audit log..."
                value={form.notes ?? ''}
                onChange={(e) => updateField('notes', e.target.value)}
              />
            </div>
          </div>

          <div className="live-preview-strip">
            <div className="preview-item">
              <span>Combined Income</span>
              <strong>${preview.totalIncome.toLocaleString()}/mo</strong>
            </div>
            <div className="preview-item">
              <span>Est. Monthly EMI (8.5%)</span>
              <strong>${preview.emi.toFixed(0)}/mo</strong>
            </div>
            <div className="preview-item">
              <span>EMI / Income Ratio</span>
              <strong>{preview.ratio.toFixed(1)}%</strong>
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={loading}>
              <Sparkles size={17} />
              {loading ? 'Scoring Application...' : 'Evaluate Loan Application'}
            </button>
          </div>
        </form>
      </div>

      {/* Right: Prediction & Explainability */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <TrendingUp size={18} />
              Underwriting Decision & Explainability
            </h2>
            <p className="card-subtitle">
              ML probability, risk classification, and feature-level impact breakdown.
            </p>
          </div>
          {result && <span className="badge primary">Record #{result.id}</span>}
        </div>

        {!result ? (
          <div className="empty-state">
            <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>
              Ready to score an application
            </p>
            <p style={{ margin: 0, fontSize: '0.88rem' }}>
              Select a preset or enter applicant details on the left, then click{' '}
              <strong>Evaluate Loan Application</strong>.
            </p>
          </div>
        ) : (
          <div>
            <div className="result-hero">
              <div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className={`badge ${result.loan_approved ? 'approved' : 'rejected'}`}>
                    {result.loan_approved ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                    {result.prediction}
                  </span>
                  <span className={`badge ${riskBadgeClass}`}>{result.risk_tier}</span>
                </div>
                <h3 className="decision-heading">
                  {result.applicant_name || 'Unnamed Applicant'}
                </h3>
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-subtle)' }}>
                  Scored by <strong>{result.model_name}</strong>
                </p>
              </div>

              <ProbabilityGauge
                probability={result.approval_probability}
                approved={result.loan_approved}
              />
            </div>

            <div className="metrics-mini-grid">
              <div className="mini-box">
                <span>Combined Income</span>
                <strong>${result.total_income.toLocaleString()}/mo</strong>
              </div>
              <div className="mini-box">
                <span>Estimated EMI</span>
                <strong>${result.monthly_emi.toLocaleString()}/mo</strong>
              </div>
              <div className="mini-box">
                <span>EMI-to-Income</span>
                <strong>{(result.emi_to_income_ratio * 100).toFixed(1)}%</strong>
              </div>
            </div>

            <div className="section-label">Key Feature Contributions (Model Log-Odds Impact)</div>
            <FeatureImpactChart impacts={result.feature_impacts} />

            <div className="section-label">Underwriting Recommendations</div>
            <ul className="rec-list">
              {result.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
