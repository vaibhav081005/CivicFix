import type { ApprovalStatus, IncidentStatus, Severity, WorkStatus } from '../types'
import { STATUS_LABEL } from '../utils/constants'

export function SeverityBadge({ severity }: { severity: Severity | null | undefined }) {
  if (!severity) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-[#64748B] border border-[#E2E8F0]">
        Unscored
      </span>
    )
  }
  const styles: Record<Severity, string> = {
    low: 'bg-teal-50 text-[#0F766E] border-teal-200',
    medium: 'bg-slate-100 text-[#101828] border-[#CBD5E1]',
    high: 'bg-amber-50 text-amber-800 border-amber-300',
    critical: 'bg-red-50 text-[#DC2626] border-red-200',
  }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold capitalize border ${styles[severity]}`}>
      {severity}
    </span>
  )
}

export function StatusBadge({ status }: { status: IncidentStatus | string }) {
  const styles: Record<string, string> = {
    submitted: 'bg-slate-100 text-[#101828] border-[#E2E8F0]',
    investigating: 'bg-amber-50 text-amber-800 border-amber-200',
    awaiting_approval: 'bg-amber-50 text-amber-800 border-amber-300',
    assigned: 'bg-sky-50 text-sky-800 border-sky-200',
    in_progress: 'bg-teal-50 text-[#0F766E] border-teal-200',
    resolved: 'bg-teal-600 text-white border-teal-700',
    rejected: 'bg-red-50 text-[#DC2626] border-red-200',
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || styles.submitted}`}>
      {STATUS_LABEL[status] || status}
    </span>
  )
}

export function ApprovalBadge({ status }: { status: ApprovalStatus | string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-800 border-amber-300',
    approved: 'bg-teal-50 text-[#0F766E] border-teal-200',
    rejected: 'bg-red-50 text-[#DC2626] border-red-200',
  }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium capitalize border ${styles[status] || styles.pending}`}>
      {status}
    </span>
  )
}

export function WorkStatusBadge({ status }: { status: WorkStatus | string }) {
  const styles: Record<string, string> = {
    pending: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]',
    assigned: 'bg-sky-50 text-sky-800 border-sky-200',
    in_progress: 'bg-amber-50 text-amber-800 border-amber-200',
    completed: 'bg-teal-50 text-[#0F766E] border-teal-200',
    cancelled: 'bg-red-50 text-[#DC2626] border-red-200',
  }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium capitalize border ${styles[status] || styles.pending}`}>
      {status.replace('_', ' ')}
    </span>
  )
}

export function ModeBadge({ mode, fallback }: { mode: string | null | undefined; fallback?: boolean }) {
  if (mode === 'gemini' && !fallback) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#172554] text-white">
        Live Gemini
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
      {fallback ? 'Simulated Fallback' : 'Simulated Demo Mode'}
    </span>
  )
}

export function SlaBadge({
  sla,
}: {
  sla?: { is_overdue: boolean; label: string; disclaimer?: string } | null
}) {
  if (!sla) return null
  if (sla.label === 'Closed') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-[#64748B] border border-[#E2E8F0]">
        Closed
      </span>
    )
  }
  return (
    <span
      title={sla.disclaimer || 'Simulated prototype SLA guideline'}
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap ${
        sla.is_overdue
          ? 'bg-red-50 text-[#DC2626] border-red-200'
          : 'bg-teal-50 text-[#0F766E] border-teal-200'
      }`}
    >
      {sla.label}
    </span>
  )
}
