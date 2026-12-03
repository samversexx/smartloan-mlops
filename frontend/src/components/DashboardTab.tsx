import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  Play,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react'
import { api } from '../api'
import { useAnimatedNumber } from '../hooks/useAnimatedNumber'
import type {
  AnalyticsSummaryResponse,
  LoanApplicationInput,
  ModelMetricsResponse,
  PredictionRecord,
} from '../types'

interface DashboardTabProps {
  refreshSignal: number
  onNavigate: (tab: 'underwrite' | 'history' | 'batch' | 'analytics') => void
  onDataUpdated: () => void
}

type CohortKey = 'credit' | 'area' | 'education' | 'married'

const DEMO_APPLICATIONS: LoanApplicationInput[] = [
  {
    applicant_name: 'Aria Montgomery',
    Gender: 'Female',
    Married: 'Yes',
    Dependents: '1',
    Education: 'Graduate',
    Self_Employed: 'No',
    ApplicantIncome: 8400,
    CoapplicantIncome: 3100,
    LoanAmount: 165,
    Loan_Amount_Term: 360,
    Credit_History: 1,
    Property_Area: 'Semiurban',
    notes: 'Demo simulation — prime joint application.',
  },
  {
    applicant_name: 'Rohan Mehta',
    Gender: 'Male',
    Married: 'Yes',
    Dependents: '2',
    Education: 'Graduate',
    Self_Employed: 'No',
    ApplicantIncome: 5200,
    CoapplicantIncome: 1500,
    LoanAmount: 140,
    Loan_Amount_Term: 360,
    Credit_History: 1,
    Property_Area: 'Urban',
    notes: 'Demo simulation — standard salaried profile.',
  },
  {
    applicant_name: 'Kieran Hale',
    Gender: 'Male',
    Married: 'No',
    Dependents: '0',
    Education: 'Not Graduate',
    Self_Employed: 'Yes',
    ApplicantIncome: 2200,
    CoapplicantIncome: 0,
    LoanAmount: 240,
    Loan_Amount_Term: 180,
    Credit_History: 1,
    Property_Area: 'Rural',
    notes: 'Demo simulation — high EMI-to-income ratio.',
  },
  {
    applicant_name: 'Sophia Alverez',
    Gender: 'Female',
    Married: 'No',
    Dependents: '1',
    Education: 'Graduate',
    Self_Employed: 'No',
    ApplicantIncome: 11500,
    CoapplicantIncome: 0,
    LoanAmount: 210,
    Loan_Amount_Term: 360,
    Credit_History: 1,
    Property_Area: 'Urban',
    notes: 'Demo simulation — strong solo earner.',
  },
  {
    applicant_name: 'Victor Sterling',
    Gender: 'Male',
    Married: 'Yes',
    Dependents: '3+',
    Education: 'Not Graduate',
    Self_Employed: 'Yes',
    ApplicantIncome: 3600,
    CoapplicantIncome: 0,
    LoanAmount: 180,
    Loan_Amount_Term: 360,
    Credit_History: 0,
    Property_Area: 'Rural',
    notes: 'Demo simulation — prior credit delinquency.',
  },
]

export function DashboardTab({ refreshSignal, onNavigate, onDataUpdated }: DashboardTabProps) {
  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null)
  const [metrics, setMetrics] = useState<ModelMetricsResponse | null>(null)
  const [recent, setRecent] = useState<PredictionRecord[]>([])
  const [cohortTab, setCohortTab] = useState<CohortKey>('credit')
  const [scope, setScope] = useState<'auto' | 'live' | 'dataset'>('auto')
  const [simulating, setSimulating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setError(null)
    try {
      const [a, m, p] = await Promise.all([
        api.getAnalyticsSummary(),
        api.getModelMetrics(),
        api.listPredictions({ limit: 8 }),
      ])
      setAnalytics(a)
      setMetrics(m)
      setRecent(p.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard, refreshSignal])

  const handleSimulateBatch = async () => {
    setSimulating(true)
    setError(null)
    try {
      for (const app of DEMO_APPLICATIONS) {
        await api.predict(app)
      }
      setScope('live')
      await loadDashboard()
      onDataUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed')
    } finally {
      setSimulating(false)
    }
  }

  const hasLive = (analytics?.live.total_predictions ?? 0) > 0
  const effectiveScope: 'live' | 'dataset' =
    scope === 'auto' ? (hasLive ? 'live' : 'dataset') : scope

  const bench = analytics?.dataset_benchmarks
  const live = analytics?.live

  const kpiTotal =
    effectiveScope === 'live' ? (live?.total_predictions ?? 0) : (bench?.total_records ?? 0)
  const kpiApprovalPct =
    effectiveScope === 'live'
      ? (live?.approval_rate ?? 0) * 100
      : (bench?.overall_approval_rate ?? 0) * 100
  const kpiAvgLoan =
    effectiveScope === 'live'
      ? (live?.avg_loan_amount ?? 0)
      : (bench?.avg_loan_amount ?? 0)
  const activeModelObj = metrics?.models.find((m) => m.is_active) ?? metrics?.models[0]
  const kpiModelF1 = (activeModelObj?.f1_score ?? 0) * 100

  const animTotal = useAnimatedNumber(kpiTotal)
  const animApprovalPct = useAnimatedNumber(kpiApprovalPct)
  const animAvgLoan = useAnimatedNumber(kpiAvgLoan)
  const animModelF1 = useAnimatedNumber(kpiModelF1)

  const approvedCount =
    effectiveScope === 'live'
      ? (live?.approved_count ?? 0)
      : Math.round((bench?.total_records ?? 0) * (bench?.overall_approval_rate ?? 0))
  const rejectedCount = Math.max(0, kpiTotal - approvedCount)
  const donutRatio = kpiTotal > 0 ? approvedCount / kpiTotal : 0
  const donutRadius = 62
  const donutCirc = 2 * Math.PI * donutRadius
  const approvedStroke = donutCirc * donutRatio

  const cohortRows = useMemo(() => {
    if (!bench) return []
    switch (cohortTab) {
      case 'credit':
        return bench.by_credit_history
      case 'area':
        return bench.by_property_area
      case 'education':
        return bench.by_education
      case 'married':
        return bench.by_married
    }
  }, [bench, cohortTab])

  const sparklinePoints = useMemo(() => {
    const ordered = [...recent].reverse()
    if (ordered.length === 0) return { line: '', area: '', dots: [] as { x: number; y: number; prob: number; name: string }[] }
    const w = 320
    const h = 82
    const padX = 12
    const padY = 10
    const stepX = ordered.length > 1 ? (w - padX * 2) / (ordered.length - 1) : 0
    const pts = ordered.map((item, idx) => {
      const x = ordered.length === 1 ? w / 2 : padX + idx * stepX
      const y = h - padY - item.approval_probability * (h - padY * 2)
      return {
        x,
        y,
        prob: item.approval_probability,
        name: item.applicant_name || `#${item.id}`,
      }
    })
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
    const area =
      pts.length > 1
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${h - 2} L ${pts[0].x.toFixed(1)} ${h - 2} Z`
        : ''
    return { line, area, dots: pts }
  }, [recent])

  if (loading && !analytics) {
    return <div className="card empty-state">Loading animated SmartLoan dashboard...</div>
  }

  return (
    <div className="dash-root">
      {/* Hero Banner */}
      <section className="dash-hero anim-fade-up">
        <div className="dash-hero-copy">
          <div className="dash-pill-live">
            <span className="pulse-ring" />
            <span>
              Active Engine: <strong>{metrics?.active_model ?? 'Random Forest'}</strong> ·{' '}
              {bench?.total_records.toLocaleString() ?? '5,000'} Training Records
            </span>
          </div>
          <h2 className="dash-hero-title">SmartLoan Credit Intelligence Dashboard</h2>
          <p className="dash-hero-sub">
            Real-time underwriting telemetry, cohort approval benchmarks, model performance, and live
            decision stream.
          </p>
        </div>

        <div className="dash-hero-actions">
          <div className="scope-toggle" role="group" aria-label="Dashboard scope">
            <button
              type="button"
              className={`scope-btn ${effectiveScope === 'live' ? 'active' : ''}`}
              onClick={() => setScope('live')}
            >
              Live Traffic ({live?.total_predictions ?? 0})
            </button>
            <button
              type="button"
              className={`scope-btn ${effectiveScope === 'dataset' ? 'active' : ''}`}
              onClick={() => setScope('dataset')}
            >
              5K Benchmark
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-hero-glow"
              onClick={() => void handleSimulateBatch()}
              disabled={simulating}
            >
              <Play size={15} />
              {simulating ? 'Scoring 5 Applicants...' : 'Simulate 5 Live Decisions'}
            </button>
            <button
              type="button"
              className="btn-hero-ghost"
              onClick={() => onNavigate('underwrite')}
            >
              Underwrite Now
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </section>

      {error && <div className="alert-error">{error}</div>}

      {/* Animated KPI Cards */}
      <section className="grid-cards-4">
        <div className="dash-kpi-card anim-fade-up anim-delay-1">
          <div className="dash-kpi-top">
            <span className="kpi-label">
              {effectiveScope === 'live' ? 'Live Scored Loans' : 'Dataset Records'}
            </span>
            <span className="kpi-icon indigo">
              <Users size={16} />
            </span>
          </div>
          <div className="kpi-value">{Math.round(animTotal).toLocaleString()}</div>
          <div className="kpi-sub">
            {approvedCount.toLocaleString()} approved · {rejectedCount.toLocaleString()} declined
          </div>
        </div>

        <div className="dash-kpi-card anim-fade-up anim-delay-2">
          <div className="dash-kpi-top">
            <span className="kpi-label">Approval Rate</span>
            <span className="kpi-icon emerald">
              <TrendingUp size={16} />
            </span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {animApprovalPct.toFixed(1)}%
          </div>
          <div className="kpi-sub">
            Baseline: {((bench?.overall_approval_rate ?? 0) * 100).toFixed(1)}% historical
          </div>
        </div>

        <div className="dash-kpi-card anim-fade-up anim-delay-3">
          <div className="dash-kpi-top">
            <span className="kpi-label">Avg Loan Requested</span>
            <span className="kpi-icon amber">
              <Cpu size={16} />
            </span>
          </div>
          <div className="kpi-value">${Math.round(animAvgLoan).toLocaleString()}k</div>
          <div className="kpi-sub">
            Avg primary income: ${Math.round(bench?.avg_applicant_income ?? 0).toLocaleString()}/mo
          </div>
        </div>

        <div className="dash-kpi-card anim-fade-up anim-delay-4">
          <div className="dash-kpi-top">
            <span className="kpi-label">Active Model F1 Score</span>
            <span className="kpi-icon purple">
              <Award size={16} />
            </span>
          </div>
          <div className="kpi-value">{animModelF1.toFixed(1)}%</div>
          <div className="kpi-sub">
            {activeModelObj?.model ?? 'Random Forest'} · Acc{' '}
            {((activeModelObj?.accuracy ?? 0) * 100).toFixed(1)}%
          </div>
        </div>
      </section>

      {/* Main Charts Row */}
      <section className="dash-grid-main">
        {/* Donut Approval Split + Risk Distribution */}
        <div className="card dash-card anim-fade-up anim-delay-2">
          <div className="card-header">
            <div>
              <h3 className="card-title">Approval vs Decline Split</h3>
              <p className="card-subtitle">
                {effectiveScope === 'live'
                  ? 'Live underwriting decisions stored in SQLite'
                  : '5,000-application benchmark cohort distribution'}
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px' }}
              onClick={() => void loadDashboard()}
              title="Refresh telemetry"
            >
              <RefreshCw size={14} />
            </button>
          </div>

          <div className="donut-layout">
            <div className="donut-wrap">
              <svg width="164" height="164" viewBox="0 0 164 164" className="donut-svg">
                <circle
                  cx="82"
                  cy="82"
                  r={donutRadius}
                  fill="none"
                  stroke="#fee2e2"
                  strokeWidth="18"
                />
                <circle
                  cx="82"
                  cy="82"
                  r={donutRadius}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={`${approvedStroke} ${donutCirc}`}
                  transform="rotate(-90 82 82)"
                  className="donut-arc"
                />
                <text x="82" y="77" textAnchor="middle" fontSize="24" fontWeight="800" fill="#0f172a">
                  {kpiTotal > 0 ? `${Math.round(donutRatio * 100)}%` : '—'}
                </text>
                <text x="82" y="96" textAnchor="middle" fontSize="11" fontWeight="600" fill="#64748b">
                  APPROVED
                </text>
              </svg>
            </div>

            <div className="donut-legend">
              <div className="legend-item">
                <span className="legend-swatch" style={{ background: '#10b981' }} />
                <div>
                  <strong>Approved</strong>
                  <span>{approvedCount.toLocaleString()} applications</span>
                </div>
              </div>
              <div className="legend-item">
                <span className="legend-swatch" style={{ background: '#ef4444' }} />
                <div>
                  <strong>Not Approved</strong>
                  <span>{rejectedCount.toLocaleString()} applications</span>
                </div>
              </div>

              <div className="section-label" style={{ marginTop: 14, marginBottom: 8 }}>
                Live Risk Tier Breakdown
              </div>
              {(['Low Risk', 'Medium Risk', 'High Risk'] as const).map((tier) => {
                const count = live?.risk_breakdown?.[tier] ?? 0
                const totalLive = Math.max(1, live?.total_predictions ?? 0)
                const pct = live?.total_predictions ? Math.round((count / totalLive) * 100) : 0
                const color =
                  tier === 'Low Risk'
                    ? '#10b981'
                    : tier === 'Medium Risk'
                      ? '#f59e0b'
                      : '#ef4444'
                return (
                  <div className="bar-row" key={tier} style={{ marginBottom: 8 }}>
                    <div className="bar-row-top" style={{ fontSize: '0.78rem' }}>
                      <span>{tier}</span>
                      <span>
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="bar-track" style={{ height: 7 }}>
                      <div
                        className="bar-fill anim-bar-grow"
                        style={{ width: `${pct}%`, background: color }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Interactive Cohort Bar Chart */}
        <div className="card dash-card anim-fade-up anim-delay-3">
          <div className="card-header">
            <div>
              <h3 className="card-title">Cohort Approval Explorer</h3>
              <p className="card-subtitle">
                Interactive approval rates across the {bench?.total_records.toLocaleString()}-row
                dataset.
              </p>
            </div>
            <div className="cohort-pills">
              {(
                [
                  ['credit', 'Credit'],
                  ['area', 'Property Area'],
                  ['education', 'Education'],
                  ['married', 'Married'],
                ] as [CohortKey, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`chip-btn ${cohortTab === key ? 'chip-active' : ''}`}
                  onClick={() => setCohortTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="vchart-wrap" key={cohortTab}>
            {cohortRows.map((row, idx) => {
              const pct = Math.round(row.approval_rate * 100)
              return (
                <div className="vchart-col" key={row.group}>
                  <div className="vchart-pct">{pct}%</div>
                  <div className="vchart-track">
                    <div
                      className="vchart-bar"
                      style={{
                        height: `${Math.max(pct, 6)}%`,
                        animationDelay: `${idx * 70}ms`,
                      }}
                    />
                  </div>
                  <div className="vchart-label" title={row.group}>
                    {row.group}
                  </div>
                  <div className="vchart-count">{row.count.toLocaleString()} rows</div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Live Activity + Sparkline & Model Leaderboard */}
      <section className="dash-grid-bottom">
        <div className="card dash-card anim-fade-up anim-delay-3">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Activity size={17} />
                Live Underwriting Stream
              </h3>
              <p className="card-subtitle">
                Latest predictions &amp; probability trajectory across recent evaluations.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ fontSize: '0.8rem', padding: '6px 11px' }}
              onClick={() => onNavigate('history')}
            >
              View Full Log
            </button>
          </div>

          {recent.length === 0 ? (
            <div className="empty-state" style={{ padding: '28px 16px' }}>
              <ShieldAlert size={28} style={{ color: 'var(--text-subtle)', marginBottom: 8 }} />
              <p style={{ fontWeight: 600, color: 'var(--text)', margin: '0 0 6px' }}>
                No live applications scored yet
              </p>
              <p style={{ margin: '0 0 14px', fontSize: '0.84rem' }}>
                Click <strong>Simulate 5 Live Decisions</strong> above or evaluate an applicant to
                stream real-time decisions here.
              </p>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleSimulateBatch()}
                disabled={simulating}
              >
                <Play size={15} />
                Run Demo Simulation
              </button>
            </div>
          ) : (
            <>
              <div className="sparkline-box">
                <div className="sparkline-meta">
                  <span>Recent Approval Probability Trend</span>
                  <strong>{recent.length} latest evaluations</strong>
                </div>
                <svg viewBox="0 0 320 84" className="sparkline-svg" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  {sparklinePoints.area && (
                    <path d={sparklinePoints.area} fill="url(#sparkFill)" />
                  )}
                  {sparklinePoints.line && (
                    <path
                      d={sparklinePoints.line}
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="sparkline-path"
                    />
                  )}
                  {sparklinePoints.dots.map((d, i) => (
                    <circle
                      key={i}
                      cx={d.x}
                      cy={d.y}
                      r="4"
                      fill={d.prob >= 0.5 ? '#10b981' : '#ef4444'}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    >
                      <title>{`${d.name}: ${Math.round(d.prob * 100)}%`}</title>
                    </circle>
                  ))}
                </svg>
              </div>

              <div className="activity-feed">
                {recent.slice(0, 5).map((item, idx) => (
                  <div
                    className="activity-row"
                    key={item.id}
                    style={{ animationDelay: `${idx * 60}ms` }}
                  >
                    <div className="activity-left">
                      <span
                        className={`activity-icon ${item.loan_approved ? 'approved' : 'rejected'}`}
                      >
                        {item.loan_approved ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                      </span>
                      <div>
                        <div className="activity-name">
                          {item.applicant_name || `Applicant #${item.id}`}
                        </div>
                        <div className="activity-meta">
                          ${item.total_income.toLocaleString()}/mo · ${item.LoanAmount}k ·{' '}
                          {item.Property_Area}
                        </div>
                      </div>
                    </div>
                    <div className="activity-right">
                      <strong
                        style={{
                          color: item.loan_approved ? 'var(--success)' : 'var(--danger)',
                        }}
                      >
                        {Math.round(item.approval_probability * 100)}%
                      </strong>
                      <span className="badge neutral" style={{ fontSize: '0.7rem' }}>
                        {item.risk_tier}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Model Leaderboard + Quick Actions */}
        <div className="card dash-card anim-fade-up anim-delay-4">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Award size={17} />
                ML Model Leaderboard
              </h3>
              <p className="card-subtitle">
                Evaluated on the 5,000-row dataset; best F1 model serves live traffic.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ fontSize: '0.8rem', padding: '6px 11px' }}
              onClick={() => onNavigate('analytics')}
            >
              Drift &amp; Weights
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {(metrics?.models ?? []).map((m, idx) => {
              const f1Pct = Math.round(m.f1_score * 1000) / 10
              const accPct = Math.round(m.accuracy * 1000) / 10
              return (
                <div className={`model-rank-row ${m.is_active ? 'active' : ''}`} key={m.model}>
                  <div className="bar-row-top" style={{ marginBottom: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <strong>{m.model}</strong>
                      {m.is_active && <span className="badge approved">Production</span>}
                    </span>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Acc {accPct}% · F1 <strong>{f1Pct}%</strong>
                    </span>
                  </div>
                  <div className="bar-track" style={{ height: 9 }}>
                    <div
                      className="bar-fill anim-bar-grow"
                      style={{
                        width: `${f1Pct}%`,
                        background: m.is_active
                          ? 'linear-gradient(90deg, #4f46e5, #10b981)'
                          : '#94a3b8',
                        animationDelay: `${idx * 90}ms`,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="quick-links-box">
            <button
              type="button"
              className="quick-link-btn"
              onClick={() => onNavigate('batch')}
            >
              <FileSpreadsheet size={16} />
              <span>Run Bulk CSV Underwriting</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
