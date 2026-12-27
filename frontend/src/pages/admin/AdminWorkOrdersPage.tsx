import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { WorkOrder } from '../../types'
import { formatDate, shortId } from '../../utils/constants'
import { ApprovalBadge, SeverityBadge, WorkStatusBadge } from '../../components/Badges'
import { ConfirmModal, EmptyState, ErrorBanner, LoadingSpinner } from '../../components/Common'
import { useToast } from '../../contexts/ToastContext'

export function AdminWorkOrdersPage() {
  const toast = useToast()
  const [items, setItems] = useState<WorkOrder[]>([])
  const [approvalFilter, setApprovalFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [rejectTarget, setRejectTarget] = useState<WorkOrder | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ limit: '100' })
      if (approvalFilter) qs.set('approval_status', approvalFilter)
      const res = await api.get<{ items: WorkOrder[] }>(`/work-orders?${qs.toString()}`)
      setItems(res.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load work orders.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approvalFilter])

  const approve = async (wo: WorkOrder) => {
    setBusy(true)
    try {
      await api.post(`/work-orders/${wo.id}/approve`, {})
      toast.success('Work order approved')
      await load()
    } catch (err) {
      toast.error('Approval failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const confirmReject = async () => {
    if (!rejectTarget || rejectReason.trim().length < 5) {
      toast.error('Please enter a rejection reason (at least 5 characters).')
      return
    }
    setBusy(true)
    try {
      await api.post(`/work-orders/${rejectTarget.id}/reject`, {
        rejection_reason: rejectReason.trim(),
      })
      toast.success('Work order rejected')
      setRejectTarget(null)
      setRejectReason('')
      await load()
    } catch (err) {
      toast.error('Rejection failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppLayout portal="admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#101828]">Work Order Management</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Pending Approval → Approved → Assigned → In Progress → Completed
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {[
          { value: '', label: 'All' },
          { value: 'pending', label: 'Pending Approval' },
          { value: 'approved', label: 'Approved' },
          { value: 'rejected', label: 'Rejected' },
        ].map((f) => (
          <button
            key={f.value || 'all'}
            type="button"
            onClick={() => setApprovalFilter(f.value)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              approvalFilter === f.value
                ? 'bg-[#101828] text-white border-[#101828]'
                : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={load} /></div>}

      {loading ? (
        <LoadingSpinner label="Loading work orders..." />
      ) : items.length === 0 ? (
        <EmptyState title="No work orders found" description="Work orders created by the AI agent or administrators will appear here." />
      ) : (
        <div className="grid gap-4">
          {items.map((wo) => (
            <div key={wo.id} className="card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                    <span className="font-mono font-semibold text-[#101828]">WO-{shortId(wo.id)}</span>
                    {wo.created_by_agent && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[#172554] font-medium">
                        AI Proposed
                      </span>
                    )}
                    <span>· {formatDate(wo.created_at)}</span>
                  </div>
                  <Link
                    to={`/admin/incidents/${wo.incident_id}`}
                    className="text-base font-semibold text-[#0F766E] hover:underline mt-1 block"
                  >
                    {wo.incident_title || 'Open related complaint'}
                  </Link>
                </div>
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={wo.priority} />
                  <ApprovalBadge status={wo.approval_status} />
                  <WorkStatusBadge status={wo.work_status} />
                </div>
              </div>

              <p className="text-sm text-[#101828]">{wo.task_description}</p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0] text-xs text-[#64748B]">
                <div className="flex flex-wrap gap-4">
                  <span><strong className="text-[#101828]">Department:</strong> {wo.department_name || 'Unassigned'}</span>
                  <span><strong className="text-[#101828]">Demo Team:</strong> {wo.team_name || 'Unassigned'}</span>
                </div>
                <div className="flex items-center gap-2">
                  {wo.approval_status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => approve(wo)}
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setRejectTarget(wo)}
                        className="btn-danger text-xs py-1.5 px-3"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                  <Link to={`/admin/incidents/${wo.incident_id}`} className="btn-secondary text-xs py-1.5 px-3">
                    Manage Details
                  </Link>
                </div>
              </div>

              {wo.rejection_reason && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-[#DC2626]">
                  <strong>Rejection reason:</strong> {wo.rejection_reason}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(rejectTarget)}
        title="Reject Work Order"
        description="Provide a reason for rejecting this work order. It will remain recorded for audit purposes."
        confirmLabel="Reject Work Order"
        danger
        loading={busy}
        onCancel={() => setRejectTarget(null)}
        onConfirm={confirmReject}
      >
        <textarea
          className="input min-h-[90px]"
          placeholder="Rejection reason..."
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </ConfirmModal>
    </AppLayout>
  )
}
