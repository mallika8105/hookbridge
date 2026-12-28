export type Provider = 'razorpay' | 'github'
export type EventStatus = 'RECEIVED' | 'DELIVERED' | 'RETRYING' | 'DLQ' | 'REJECTED'

export interface User {
  id: number
  email: string
}

export interface Endpoint {
  id: number
  name: string
  provider: Provider
  secret: string
  targetUrl: string
  isActive: boolean
  ingestUrl: string
  createdAt: string
}

export interface EventSummary {
  id: number
  endpoint_id: number
  endpoint_name: string
  provider: Provider
  idempotency_key: string | null
  event_type: string | null
  status: EventStatus
  attempts: number
  rejection_reason: string | null
  created_at: string
  updated_at: string
  last_http_status: number | null
  last_latency_ms: number | null
}

export interface DeliveryAttempt {
  id: number
  attempt_number: number
  http_status: number | null
  latency_ms: number
  response_body: string | null
  error_message: string | null
  attempted_at: string
}

export interface EventDetail extends EventSummary {
  headers_json: Record<string, string>
  payload_json: unknown
  target_url: string
  endpoint_name: string
}

export interface EventUpdate {
  eventId: number
  endpointId: number
  status: EventStatus
  attempts: number
  eventType?: string | null
  httpStatus?: number | null
  latencyMs?: number | null
  error?: string | null
  at: string
}

export interface MockTargetConfig {
  mode: 'ok' | 'fail_first_n' | 'random' | 'slow' | 'always_fail'
  failFirstN: number
  failRate: number
  failStatus: 500 | 502 | 503 | 504
  latencyMs: number
  alwaysFailKeys: string[]
}

export type MetricsRange = '1h' | '24h' | '7d'

export interface Metrics {
  range: MetricsRange
  bucket: string
  series: { bucket: string; delivered: number; in_flight: number; dlq: number; rejected: number }[]
  counts: Partial<Record<EventStatus, number>>
  attemptsHistogram: { attempts: number; count: number }[]
  latency: { attempts: number; p50: number | null; p95: number | null; p99: number | null; succeeded: number }
  endpoints: { id: number; name: string; provider: Provider; is_active: boolean; total: number; delivered: number; dlq: number; rejected: number; last_event_at: string | null }[]
}
