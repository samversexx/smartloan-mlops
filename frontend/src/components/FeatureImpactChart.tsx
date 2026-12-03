import type { FeatureImpact } from '../types'

interface FeatureImpactChartProps {
  impacts: FeatureImpact[]
  maxItems?: number
}

export function FeatureImpactChart({ impacts, maxItems = 7 }: FeatureImpactChartProps) {
  const visible = impacts.slice(0, maxItems)
  const maxAbs = Math.max(0.15, ...visible.map((item) => Math.abs(item.impact)))

  return (
    <div className="impact-list">
      {visible.map((item) => {
        const widthPct = Math.min(100, Math.round((Math.abs(item.impact) / maxAbs) * 100))
        const sign = item.impact > 0 ? '+' : ''
        const valColor =
          item.direction === 'positive'
            ? 'var(--success)'
            : item.direction === 'negative'
              ? 'var(--danger)'
              : 'var(--text-subtle)'

        return (
          <div className="impact-row" key={item.feature}>
            <div className="impact-label" title={`${item.label}: ${item.value}`}>
              {item.label}
              <span className="impact-sub">{String(item.value)}</span>
            </div>
            <div className="impact-track">
              <div
                className={`impact-fill ${item.direction}`}
                style={{ width: `${Math.max(widthPct, 4)}%` }}
              />
            </div>
            <div className="impact-val" style={{ color: valColor }}>
              {sign}
              {item.impact.toFixed(2)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
