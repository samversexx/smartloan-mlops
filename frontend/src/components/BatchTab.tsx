import { useState } from 'react'
import { Download, FileSpreadsheet, Play, Upload } from 'lucide-react'
import { api } from '../api'
import type { BatchPredictionResponse } from '../types'

interface BatchTabProps {
  onBatchSaved: () => void
}

const SAMPLE_CSV = `applicant_name,Gender,Married,Dependents,Education,Self_Employed,ApplicantIncome,CoapplicantIncome,LoanAmount,Loan_Amount_Term,Credit_History,Property_Area
Elena Vance,Female,Yes,2,Graduate,No,7200,2400,145,360,1,Semiurban
Marcus Chen,Male,No,1,Not Graduate,Yes,3400,0,190,180,1,Rural
Devon Brooks,Male,No,3+,Not Graduate,Yes,2400,0,220,360,0,Rural
Priya Nair,Female,Yes,0,Graduate,No,6100,1800,130,360,1,Urban
Liam Patel,Male,Yes,1,Graduate,No,4800,1200,115,360,1,Semiurban`

export function BatchTab({ onBatchSaved }: BatchTabProps) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV)
  const [saveToHistory, setSaveToHistory] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<BatchPredictionResponse | null>(null)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result)
      }
    }
    reader.readAsText(file)
  }

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'smartloan_batch_template.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleExportResults = () => {
    if (!result) return
    const headers = [
      'row_index',
      'applicant_name',
      'prediction',
      'approval_probability',
      'risk_tier',
      'monthly_emi',
      'emi_to_income_ratio',
      'LoanAmount',
      'ApplicantIncome',
      'CoapplicantIncome',
      'total_income',
      'Credit_History',
      'Property_Area',
    ]
    const rows = result.results.map((r) =>
      [
        r.row_index,
        `"${(r.applicant_name ?? '').replace(/"/g, '""')}"`,
        r.prediction,
        r.approval_probability,
        r.risk_tier,
        r.monthly_emi,
        r.emi_to_income_ratio,
        r.LoanAmount,
        r.ApplicantIncome,
        r.CoapplicantIncome,
        r.total_income,
        r.Credit_History,
        r.Property_Area,
      ].join(',')
    )
    const csvOut = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csvOut], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'smartloan_batch_results.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleRunBatch = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.predictBatchCsv(csvText, saveToHistory)
      setResult(res)
      if (saveToHistory && res.processed_count > 0) {
        onBatchSaved()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch scoring failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <FileSpreadsheet size={18} />
              Batch CSV Underwriting
            </h2>
            <p className="card-subtitle">
              Upload or paste up to 500 loan applications in CSV format for bulk scoring.
            </p>
          </div>
          <div className="toolbar-group">
            <button type="button" className="btn-secondary" onClick={handleDownloadSample}>
              <Download size={15} />
              Download Sample CSV
            </button>
            <label className="btn-secondary" style={{ cursor: 'pointer' }}>
              <Upload size={15} />
              Upload .CSV File
              <input type="file" accept=".csv,text/csv" hidden onChange={handleFileUpload} />
            </label>
          </div>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <div className="field">
          <label htmlFor="batch_csv">CSV Input Data</label>
          <textarea
            id="batch_csv"
            rows={7}
            style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.8rem' }}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
        </div>

        <div className="toolbar" style={{ marginTop: 14, marginBottom: 0 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={saveToHistory}
              onChange={(e) => setSaveToHistory(e.target.checked)}
            />
            Persist scored rows to SQLite Prediction History
          </label>

          <button type="button" className="btn-primary" onClick={() => void handleRunBatch()} disabled={loading}>
            <Play size={16} />
            {loading ? 'Scoring Batch...' : 'Run Batch Scoring'}
          </button>
        </div>
      </div>

      {result && (
        <>
          <div className="grid-cards-4">
            <div className="kpi-card">
              <div className="kpi-label">Processed Rows</div>
              <div className="kpi-value">
                {result.processed_count} / {result.total_rows}
              </div>
              <div className="kpi-sub">{result.error_count} validation error(s)</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Approved</div>
              <div className="kpi-value" style={{ color: 'var(--success)' }}>
                {result.approved_count}
              </div>
              <div className="kpi-sub">
                {(result.approval_rate * 100).toFixed(1)}% batch approval rate
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Not Approved</div>
              <div className="kpi-value" style={{ color: 'var(--danger)' }}>
                {result.rejected_count}
              </div>
              <div className="kpi-sub">Requires manual review or decline</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Avg Approval Odds</div>
              <div className="kpi-value">{(result.avg_probability * 100).toFixed(1)}%</div>
              <div className="kpi-sub">Avg loan: ${result.avg_loan_amount}k</div>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="alert-error">
              <strong>Row Validation Warnings:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {result.errors.map((err) => (
                  <li key={err.row_index}>
                    Row {err.row_index}: {err.error}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Scored Batch Results</h3>
              <button type="button" className="btn-secondary" onClick={handleExportResults}>
                <Download size={15} />
                Export Results CSV
              </button>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Applicant</th>
                    <th>Income</th>
                    <th>Loan ($k)</th>
                    <th>Est. EMI</th>
                    <th>Credit</th>
                    <th>Area</th>
                    <th>Probability</th>
                    <th>Decision</th>
                    <th>Risk Tier</th>
                  </tr>
                </thead>
                <tbody>
                  {result.results.map((r) => (
                    <tr key={r.row_index}>
                      <td>#{r.row_index}</td>
                      <td>
                        <strong>{r.applicant_name || `Row ${r.row_index}`}</strong>
                      </td>
                      <td>
                        <strong>${r.total_income.toLocaleString()}</strong>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-subtle)' }}>
                          ${r.ApplicantIncome.toLocaleString()} + ${r.CoapplicantIncome.toLocaleString()}
                        </div>
                      </td>
                      <td>${r.LoanAmount}k</td>
                      <td>${r.monthly_emi.toFixed(0)}/mo</td>
                      <td>{r.Credit_History}</td>
                      <td>{r.Property_Area}</td>
                      <td>
                        <strong>{Math.round(r.approval_probability * 100)}%</strong>
                      </td>
                      <td>
                        <span className={`badge ${r.loan_approved ? 'approved' : 'rejected'}`}>
                          {r.prediction}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            r.risk_tier === 'Low Risk'
                              ? 'approved'
                              : r.risk_tier === 'Medium Risk'
                                ? 'warning'
                                : 'rejected'
                          }`}
                        >
                          {r.risk_tier}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
