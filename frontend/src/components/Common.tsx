import React from 'react'
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react'
import { TiltCard3D, AnimatedNumber } from './Motion3D'

export function LoadingSpinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-[#64748B]">
      <Loader2 className="w-6 h-6 animate-spin text-[#0F766E] mb-2" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="card p-10 text-center flex flex-col items-center">
      <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center mb-3 text-[#64748B]">
        <Inbox className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#101828]">{title}</h3>
      <p className="text-sm text-[#64748B] mt-1 max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
      <div className="flex-1 text-sm text-[#101828]">
        <p className="font-medium text-[#DC2626]">Something went wrong</p>
        <p className="mt-0.5 text-[#64748B]">{message}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary text-xs py-1.5 px-3">
          Retry
        </button>
      )}
    </div>
  )
}

export function SkeletonCard() {
  return (
    <div className="card p-5 animate-pulse">
      <div className="h-3 w-24 bg-slate-200 rounded mb-3" />
      <div className="h-7 w-16 bg-slate-200 rounded mb-2" />
      <div className="h-2.5 w-32 bg-slate-100 rounded" />
    </div>
  )
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  danger?: boolean
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
  children?: React.ReactNode
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-[#101828]/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xl max-w-md w-full p-6">
        <h3 className="text-base font-semibold text-[#101828]">{title}</h3>
        <p className="text-sm text-[#64748B] mt-1.5">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary" disabled={loading}>
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={danger ? 'btn-danger' : 'btn-primary'}
            disabled={loading}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  accent,
  icon: Icon,
}: {
  label: string
  value: string | number
  hint?: string
  accent?: 'teal' | 'orange' | 'red' | 'navy'
  icon?: React.ComponentType<{ className?: string }>
}) {
  const iconStyle =
    accent === 'teal'
      ? 'bg-teal-50 text-[#0F766E]'
      : accent === 'orange'
      ? 'bg-amber-50 text-amber-600'
      : accent === 'red'
      ? 'bg-red-50 text-[#DC2626]'
      : 'bg-slate-100 text-[#172554]'
  return (
    <TiltCard3D intensity={5}>
      <div className="card p-5 h-full transition-shadow duration-200 hover:shadow-md hover:border-[#14B8A6]/50">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-[#64748B] uppercase tracking-wide">{label}</span>
          {Icon && (
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconStyle}`}>
              <Icon className="w-4 h-4" />
            </div>
          )}
        </div>
        <p className="text-2xl font-bold text-[#101828] mt-2 tabular-nums">
          <AnimatedNumber value={value} />
        </p>
        {hint && <p className="text-xs text-[#64748B] mt-1">{hint}</p>}
      </div>
    </TiltCard3D>
  )
}
