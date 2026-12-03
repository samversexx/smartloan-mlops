import { useCallback, useEffect, useState } from 'react'
import { Eye, RefreshCw, Trash2, X } from 'lucide-react'
import { api } from '../api'
import type { PredictionRecord } from '../types'
import { FeatureImpactChart } from './FeatureImpactChart'
import { ProbabilityGauge } from './ProbabilityGauge'

interface HistoryTabProps {
  refreshSignal: number
  onHistoryChanged: () => void
}

export function HistoryTab({ refreshSignal, onHistoryChanged }: HistoryTabProps) {
  const [items, setItems] = useState<PredictionRecord[]>([])
  const [total, setTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'rejected'>('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<PredictionRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.listPredictions({
        status: statusFilter,
        search,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load history')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, search])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory, refreshSignal])

  const handleDelete = async (id: number) => {
    try {
      await api.deletePrediction(id)
      if (selected?.id === id) setSelected(null)
      await loadHistory()
      onHistoryChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const handleClearAll = async () => {
    if (!window.confirm('Clear all persisted prediction records?')) return
    try {
      await api.clearPredictions()
      setSelected(null)
      await loadHistory()
      onHistoryChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clear failed')
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Prediction Audit Log</h2>
          <p className="card-subtitle">
            Persisted SQLite underwriting decisions ({total} matching record{total === 1 ? '' : 's'}).
          </p>
        </div>
        <div className="toolbar-group">
          <button type="button" className="btn-secondary" onClick={() => void loadHistory()}>
            <RefreshCw size={15} />
            Refresh
          </button>
          {items.length > 0 && (
            <button type="button" className="btn-danger-ghost" onClick={() => void handleClearAll()}>
              <Trash2 size={14} />
              Clear All
            </button>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <input
            type="text"
            className="search-input"
            placeholder="Search name, area, education, risk..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="search-input"
            style={{ minWidth: 160 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'approved' | 'rejected')}
          >
            <option value="all">All Decisions</option>
            <option value="approved">Approved Only</option>
            <option value="rejected">Not Approved Only</option>
          </select>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading && items.length === 0 ? (
        <div className="empty-state">Loading prediction history...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
            No logged predictions found
          </p>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            Score an application in the Underwriter tab or save a batch run to populate this audit log.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Applicant</th>
                <th>Income</th>
                <th>Loan ($k)</th>
                <th>Credit</th>
                <th>Area</th>
                <th>Probability</th>
                <th>Decision</th>
                <th>Risk Tier</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="clickable-row" onClick={() => setSelected(row)}>
                  <td>#{row.id}</td>
                  <td>
                    <strong>{row.applicant_name || 'Unnamed Applicant'}</strong>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
                      {new Date(row.created_at).toLocaleString()}
                    </div>
                  </td>
                  <td>
                    <strong>${row.total_income.toLocaleString()}</strong>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-subtle)' }}>
                      ${row.ApplicantIncome.toLocaleString()} + ${row.CoapplicantIncome.toLocaleString()}
                    </div>
                  </td>
                  <td>${row.LoanAmount}k</td>
                  <td>{row.Credit_History === 1 ? 'Good (1)' : 'Poor (0)'}</td>
                  <td>{row.Property_Area}</td>
                  <td>
                    <strong>{Math.round(row.approval_probability * 100)}%</strong>
                  </td>
                  <td>
                    <span className={`badge ${row.loan_approved ? 'approved' : 'rejected'}`}>
                      {row.prediction}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        row.risk_tier === 'Low Risk'
                          ? 'approved'
                          : row.risk_tier === 'Medium Risk'
                            ? 'warning'
                            : 'rejected'
                      }`}
                    >
                      {row.risk_tier}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '5px 9px', fontSize: '0.78rem' }}
                        onClick={() => setSelected(row)}
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn-danger-ghost"
                        style={{ padding: '5px 9px' }}
                        onClick={() => void handleDelete(row.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div>
                <h3 className="card-title">
                  Record #{selected.id} — {selected.applicant_name || 'Unnamed Applicant'}
                </h3>
                <p className="card-subtitle">
                  Evaluated {new Date(selected.created_at).toLocaleString()} via {selected.model_name}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: 6 }}
                onClick={() => setSelected(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="result-hero">
              <div>
                <span className={`badge ${selected.loan_approved ? 'approved' : 'rejected'}`}>
                  {selected.prediction}
                </span>
                <p style={{ margin: '10px 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                  {selected.Gender} · Married: {selected.Married} · {selected.Education} ·{' '}
                  {selected.Property_Area}
                </p>
                {selected.notes && (
                  <p style={{ margin: '6px 0 0', fontSize: '0.84rem', fontStyle: 'italic' }}>
                    “{selected.notes}”
                  </p>
                )}
              </div>
              <ProbabilityGauge
                probability={selected.approval_probability}
                approved={selected.loan_approved}
              />
            </div>

            <div className="metrics-mini-grid">
              <div className="mini-box">
                <span>Total Income</span>
                <strong>${selected.total_income.toLocaleString()}/mo</strong>
              </div>
              <div className="mini-box">
                <span>Estimated EMI</span>
                <strong>${selected.monthly_emi.toLocaleString()}/mo</strong>
              </div>
              <div className="mini-box">
                <span>Loan Term</span>
                <strong>{selected.Loan_Amount_Term} mo</strong>
              </div>
            </div>

            <div className="section-label">Feature Impact Breakdown</div>
            <FeatureImpactChart impacts={selected.feature_impacts} maxItems={11} />
          </div>
        </div>
      )}
    </div>
  )
}
