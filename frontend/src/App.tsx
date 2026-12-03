import { useCallback, useEffect, useState } from 'react'
import {
  BarChart2,
  Calculator,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  ShieldCheck,
} from 'lucide-react'
import { api } from './api'
import { AnalyticsTab } from './components/AnalyticsTab'
import { BatchTab } from './components/BatchTab'
import { DashboardTab } from './components/DashboardTab'
import { HistoryTab } from './components/HistoryTab'
import { UnderwriterTab } from './components/UnderwriterTab'
import type { HealthResponse } from './types'

type TabKey = 'dashboard' | 'underwrite' | 'history' | 'batch' | 'analytics'

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [apiOnline, setApiOnline] = useState<boolean>(false)
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [historyCount, setHistoryCount] = useState<number>(0)

  const refreshGlobalState = useCallback(async () => {
    try {
      const [h, hist] = await Promise.all([
        api.getHealth(),
        api.listPredictions({ limit: 1 }),
      ])
      setHealth(h)
      setApiOnline(true)
      setHistoryCount(hist.total)
    } catch {
      setApiOnline(false)
    }
  }, [])

  useEffect(() => {
    void refreshGlobalState()
  }, [refreshGlobalState, refreshSignal])

  const triggerRefresh = () => {
    setRefreshSignal((prev) => prev + 1)
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="brand-title">SmartLoan AI</h1>
              <p className="brand-subtitle">
                Credit Underwriting, Explainability &amp; MLOps Platform
              </p>
            </div>
          </div>

          <div className="health-pill">
            <span className={`status-dot ${apiOnline ? 'online' : 'offline'}`} />
            {apiOnline && health
              ? `API Online · ${health.active_model}`
              : 'Connecting to FastAPI Backend...'}
          </div>
        </div>
      </header>

      <nav className="nav-bar" aria-label="Primary">
        <div className="nav-inner">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard size={16} />
            Dashboard
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'underwrite' ? 'active' : ''}`}
            onClick={() => setActiveTab('underwrite')}
          >
            <Calculator size={16} />
            Loan Underwriter
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            <History size={16} />
            Application History
            <span className="nav-badge">{historyCount}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'batch' ? 'active' : ''}`}
            onClick={() => setActiveTab('batch')}
          >
            <FileSpreadsheet size={16} />
            Batch CSV Scoring
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => setActiveTab('analytics')}
          >
            <BarChart2 size={16} />
            MLOps &amp; Drift Analytics
          </button>
        </div>
      </nav>

      <main className="main-container">
        {activeTab === 'dashboard' && (
          <DashboardTab
            refreshSignal={refreshSignal}
            onNavigate={(tab) => setActiveTab(tab)}
            onDataUpdated={triggerRefresh}
          />
        )}
        {activeTab === 'underwrite' && <UnderwriterTab onPredictionSaved={triggerRefresh} />}
        {activeTab === 'history' && (
          <HistoryTab refreshSignal={refreshSignal} onHistoryChanged={triggerRefresh} />
        )}
        {activeTab === 'batch' && <BatchTab onBatchSaved={triggerRefresh} />}
        {activeTab === 'analytics' && <AnalyticsTab refreshSignal={refreshSignal} />}
      </main>
    </div>
  )
}

export default App
