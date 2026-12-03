interface ProbabilityGaugeProps {
  probability: number
  approved: boolean
}

export function ProbabilityGauge({ probability, approved }: ProbabilityGaugeProps) {
  const pct = Math.max(0, Math.min(100, Math.round(probability * 100)))
  const radius = 56
  const circumference = Math.PI * radius
  const dashOffset = circumference * (1 - pct / 100)
  const strokeColor = approved ? '#059669' : '#dc2626'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 150 }}>
      <svg width="150" height="88" viewBox="0 0 150 88" aria-label={`Approval probability ${pct}%`}>
        <path
          d="M 19 74 A 56 56 0 0 1 131 74"
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 19 74 A 56 56 0 0 1 131 74"
          fill="none"
          stroke={strokeColor}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.45s ease' }}
        />
        <text
          x="75"
          y="64"
          textAnchor="middle"
          fontSize="24"
          fontWeight="800"
          fill="#0f172a"
        >
          {pct}%
        </text>
        <text
          x="75"
          y="82"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="600"
          fill="#64748b"
        >
          APPROVAL ODDS
        </text>
      </svg>
    </div>
  )
}
