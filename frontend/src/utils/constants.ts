import type { Category, IncidentStatus, Severity } from '../types'

export const CATEGORIES: Array<{ value: Category; label: string }> = [
  { value: 'road_damage', label: 'Road Damage / Pothole' },
  { value: 'garbage_overflow', label: 'Garbage Overflow' },
  { value: 'water_leakage', label: 'Water Leakage' },
  { value: 'drainage_blockage', label: 'Drainage Blockage' },
  { value: 'broken_streetlight', label: 'Broken Streetlight' },
  { value: 'public_infrastructure', label: 'Public Infrastructure Damage' },
  { value: 'pedestrian_safety', label: 'Pedestrian Safety' },
  { value: 'other', label: 'Other Civic Issues' },
]

export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  CATEGORIES.map((c) => [c.value, c.label]),
)

export const STATUS_OPTIONS: Array<{ value: IncidentStatus | ''; label: string }> = [
  { value: '', label: 'All' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'investigating', label: 'Investigating' },
  { value: 'awaiting_approval', label: 'Awaiting Approval' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
]

export const STATUS_LABEL: Record<string, string> = {
  submitted: 'Submitted',
  investigating: 'Investigating',
  awaiting_approval: 'Awaiting Approval',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
}

export const SEVERITY_COLOR: Record<Severity, string> = {
  low: '#0F766E',
  medium: '#64748B',
  high: '#F59E0B',
  critical: '#DC2626',
}

export const DEFAULT_MAP_CENTER: [number, number] = [18.5204, 73.8567]

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase()
}
