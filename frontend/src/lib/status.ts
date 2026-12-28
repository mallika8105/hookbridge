import { CircleCheck, CircleX, Clock, Ban, Inbox, type LucideIcon } from 'lucide-react'
import type { EventStatus } from './types'

export interface StatusMeta {
  label: string
  icon: LucideIcon
  /** text + soft background classes for badges */
  badge: string
  /** chart fill (status palette) */
  chart: string
}

export const STATUS: Record<EventStatus, StatusMeta> = {
  DELIVERED: { label: 'Delivered', icon: CircleCheck, badge: 'text-good bg-good-soft', chart: '#0aac23' },
  RETRYING: { label: 'Retrying', icon: Clock, badge: 'text-warn bg-warn-soft', chart: '#fbb315' },
  RECEIVED: { label: 'Queued', icon: Inbox, badge: 'text-info bg-info-soft', chart: '#257de0' },
  DLQ: { label: 'Dead-lettered', icon: CircleX, badge: 'text-bad bg-bad-soft', chart: '#dc3c3d' },
  REJECTED: { label: 'Rejected', icon: Ban, badge: 'text-ink-2 bg-canvas ring-1 ring-inset ring-line', chart: '#a3a6ab' },
}
