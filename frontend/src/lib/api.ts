import type { Endpoint, EventDetail, EventStatus, EventSummary, DeliveryAttempt, Metrics, MetricsRange, MockTargetConfig, User } from './types'

const TOKEN_KEY = 'hookbridge.token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Fired on any 401 so the app can drop back to the login screen (e.g. expired JWT). */
export const UNAUTHORIZED_EVENT = 'hookbridge:unauthorized'

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  const token = tokenStore.get()
  if (token) headers.set('authorization', `Bearer ${token}`)

  const res = await fetch(path, { ...init, headers })
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && token) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
    throw new ApiError(res.status, body.error ?? res.statusText)
  }
  return body as T
}

const json = (data: unknown) => JSON.stringify(data)

export const api = {
  register: (email: string, password: string) =>
    request<{ user: User; token: string }>('/api/auth/register', { method: 'POST', body: json({ email, password }) }),
  login: (email: string, password: string) =>
    request<{ user: User; token: string }>('/api/auth/login', { method: 'POST', body: json({ email, password }) }),
  meta: () => request<{ mockTargetUrl: string | null; publicBaseUrl: string }>('/api/meta'),
  me: () => request<{ user: User }>('/api/auth/me'),

  listEndpoints: () => request<{ endpoints: Endpoint[] }>('/api/endpoints'),
  createEndpoint: (data: { name: string; provider: string; targetUrl: string }) =>
    request<{ endpoint: Endpoint }>('/api/endpoints', { method: 'POST', body: json(data) }),
  updateEndpoint: (id: number, data: Partial<{ name: string; targetUrl: string; isActive: boolean; rotateSecret: boolean }>) =>
    request<{ endpoint: Endpoint }>(`/api/endpoints/${id}`, { method: 'PATCH', body: json(data) }),
  deleteEndpoint: (id: number) => request<void>(`/api/endpoints/${id}`, { method: 'DELETE' }),
  sendTest: (id: number) => request<{ eventId: number }>(`/api/endpoints/${id}/test`, { method: 'POST' }),

  listEvents: (params: { status?: EventStatus; cursor?: number; limit?: number; q?: string; endpointId?: number }) => {
    const q = new URLSearchParams()
    if (params.status) q.set('status', params.status)
    if (params.q) q.set('q', params.q)
    if (params.endpointId) q.set('endpointId', String(params.endpointId))
    if (params.cursor) q.set('cursor', String(params.cursor))
    q.set('limit', String(params.limit ?? 30))
    return request<{ events: EventSummary[]; nextCursor: number | null }>(`/api/events?${q}`)
  },
  getEvent: (id: number) => request<{ event: EventDetail; attempts: DeliveryAttempt[] }>(`/api/events/${id}`),
  metrics: (range: MetricsRange) => request<Metrics>(`/api/metrics?range=${range}`),
  stats: () => request<{ counts: Partial<Record<EventStatus, number>> }>('/api/events/stats'),
  replay: (id: number) => request<{ replayed: boolean }>(`/api/events/${id}/replay`, { method: 'POST' }),

  getMockConfig: () => request<{ config: MockTargetConfig; stats: { received: number; ok: number; failed: number } }>('/mock-target/config'),
  setMockConfig: (cfg: Partial<MockTargetConfig>) =>
    request<{ config: MockTargetConfig }>('/mock-target/config', { method: 'PUT', body: json(cfg) }),
}
