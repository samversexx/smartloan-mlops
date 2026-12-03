import { useCallback, useEffect, useState } from 'react'
import { Activity, Award, BarChart3, RefreshCw } from 'lucide-react'
import { api } from '../api'
import type { AnalyticsSummaryResponse, ModelMetricsResponse } from '../types'

interface AnalyticsTabProps {
  refreshSignal: number
}

export function AnalyticsTab({ refreshSignal }: AnalyticsTabProps) {
  const [metrics, setMetrics] = useState<ModelMetricsResponse | null>(null)
  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [m, a] = await Promise.all([api.getModelMetrics(), api.getAnalyticsSummary()])
      setMetrics(m)
      setAnalytics(a)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load MLOps analytics')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll, refreshSignal])

  if (loading && !analytics) {
    return <div className="card empty-state">Loading model metrics and MLOps analytics...</div>
  }

  if (error) {
    return <div className="alert-error">{error}</div>
  }

  if (!metrics || !analytics) return null

  const { live, dataset_benchmarks: bench, drift_monitor: drift } = analytics
  const maxCoef = Math.max(0.2, ...metrics.global_feature_weights.map((w) => w.abs_coefficient))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Live KPI Summary */}
      <div className="grid-cards-4">
        <div className="kpi-card">
          <div className="kpi-label">Active Production Model</div>
          <div className="kpi-value" style={{ fontSize: '1.25rem' }}>
            {metrics.active_model}
          </div>
          <div className="kpi-sub">Selected by highest F1 score</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Live Scored Applications</div>
          <div className="kpi-value">{live.total_predictions}</div>
          <div className="kpi-sub">
            {live.approved_count} approved · {live.rejected_count} rejected
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Live Approval Rate</div>
          <div className="kpi-value">{(live.approval_rate * 100).toFixed(1)}%</div>
          <div className="kpi-sub">
            Training baseline: {(bench.overall_approval_rate * 100).toFixed(1)}%
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Training Dataset Size</div>
          <div className="kpi-value">{bench.total_records}</div>
          <div className="kpi-sub">Avg loan amount: ${bench.avg_loan_amount}k</div>
        </div>
      </div>

      {/* Model Comparison & Global Weights */}
      <div className="grid-cards-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Award size={18} />
                Model Evaluation Leaderboard
              </h2>
              <p className="card-subtitle">
                Metrics logged during training pipeline (`model_metrics.csv`).
              </p>
            </div>
            <button type="button" className="btn-secondary" onClick={() => void loadAll()}>
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Accuracy</th>
                  <th>F1 Score</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {metrics.models.map((m) => (
                  <tr key={m.model}>
                    <td>
                      <strong>{m.model}</strong>
                    </td>
                    <td>{(m.accuracy * 100).toFixed(2)}%</td>
                    <td>{m.f1_score.toFixed(4)}</td>
                    <td>
                      {m.is_active ? (
                        <span className="badge approved">Active in API</span>
                      ) : (
                        <span className="badge neutral">Candidate</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <BarChart3 size={18} />
                Global Model Feature Weights
              </h2>
              <p className="card-subtitle">
                Top standardized coefficients driving {metrics.active_model}.
              </p>
            </div>
          </div>

          <div className="impact-list">
            {metrics.global_feature_weights.slice(0, 8).map((w) => {
              const pct = Math.round((w.abs_coefficient / maxCoef) * 100)
              const dir = w.coefficient >= 0 ? 'positive' : 'negative'
              return (
                <div className="impact-row" key={w.feature}>
                  <div className="impact-label" title={w.feature}>
                    {w.feature}
                  </div>
                  <div className="impact-track">
                    <div className={`impact-fill ${dir}`} style={{ width: `${Math.max(pct, 5)}%` }} />
                  </div>
                  <div
                    className="impact-val"
                    style={{ color: dir === 'positive' ? 'var(--success)' : 'var(--danger)' }}
                  >
                    {w.coefficient > 0 ? '+' : ''}
                    {w.coefficient.toFixed(2)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Training Benchmarks & Live Drift Monitor */}
      <div className="grid-cards-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Training Cohort Approval Benchmarks</h2>
              <p className="card-subtitle">
                Historical approval rates across {bench.total_records} processed loan records.
              </p>
            </div>
          </div>

          <div className="section-label" style={{ marginTop: 0 }}>
            By Credit History
          </div>
          {bench.by_credit_history.map((item) => (
            <div className="bar-row" key={item.group}>
              <div className="bar-row-top">
                <span>
                  {item.group} ({item.count} apps)
                </span>
                <span>{(item.approval_rate * 100).toFixed(1)}%</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${item.approval_rate * 100}%` }} />
              </div>
            </div>
          ))}

          <div className="section-label">By Property Area</div>
          {bench.by_property_area.map((item) => (
            <div className="bar-row" key={item.group}>
              <div className="bar-row-top">
                <span>
                  {item.group} ({item.count} apps)
                </span>
                <span>{(item.approval_rate * 100).toFixed(1)}%</span>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${item.approval_rate * 100}%`, background: '#059669' }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Activity size={18} />
                Live Feature Drift Monitor
              </h2>
              <p className="card-subtitle">
                Compares live SQLite predictions against the training reference distribution.
              </p>
            </div>
          </div>

          {drift.length === 0 ? (
            <div className="empty-state">
              <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                No live traffic recorded yet
              </p>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Submit one or more applications in the Underwriter tab to compare live incoming
                feature distributions against training baselines.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>Train Mean</th>
                    <th>Live Mean</th>
                    <th>Shift</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {drift.map((d) => (
                    <tr key={d.metric}>
                      <td>
                        <strong>{d.metric}</strong>
                      </td>
                      <td>{d.reference_mean}</td>
                      <td>{d.live_mean}</td>
                      <td>
                        {d.shift_percent > 0 ? '+' : ''}
                        {d.shift_percent}%
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            d.status === 'Normal'
                              ? 'approved'
                              : d.status === 'Watch'
                                ? 'warning'
                                : 'rejected'
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
