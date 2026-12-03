import type {
  AnalyticsSummaryResponse,
  BatchPredictionResponse,
  HealthResponse,
  LoanApplicationInput,
  ModelMetricsResponse,
  PredictionListResponse,
  PredictionResponse,
} from './types'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (typeof data?.detail === 'string') {
        message = data.detail
      } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
        message = data.detail.map((d: { msg?: string; loc?: string[] }) => `${d.loc?.join('.')}: ${d.msg}`).join('; ')
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(message)
  }

  return res.json() as Promise<T>
}

export const api = {
  getHealth: () => request<HealthResponse>('/health'),

  predict: (payload: LoanApplicationInput) =>
    request<PredictionResponse>('/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  predictBatchCsv: (csvContent: string, saveToHistory: boolean) =>
    request<BatchPredictionResponse>('/predict/batch-csv', {
      method: 'POST',
      body: JSON.stringify({ csv_content: csvContent, save_to_history: saveToHistory }),
    }),

  listPredictions: (params: { status?: string; search?: string; limit?: number; offset?: number }) => {
    const query = new URLSearchParams()
    if (params.status && params.status !== 'all') query.set('status', params.status)
    if (params.search?.trim()) query.set('search', params.search.trim())
    if (params.limit) query.set('limit', String(params.limit))
    if (params.offset) query.set('offset', String(params.offset))
    const qs = query.toString()
    return request<PredictionListResponse>(`/predictions${qs ? `?${qs}` : ''}`)
  },

  deletePrediction: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/predictions/${id}`, {
      method: 'DELETE',
    }),

  clearPredictions: () =>
    request<{ deleted_count: number }>('/predictions', {
      method: 'DELETE',
    }),

  getModelMetrics: () => request<ModelMetricsResponse>('/models/metrics'),

  getAnalyticsSummary: () => request<AnalyticsSummaryResponse>('/analytics/summary'),
}
