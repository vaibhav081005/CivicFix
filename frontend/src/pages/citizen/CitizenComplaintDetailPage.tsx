import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Bot, CheckCircle2, Loader2, MapPin, RefreshCw } from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { Incident, IncidentUpdate, WorkOrder } from '../../types'
import { CATEGORY_LABEL, formatDate, shortId } from '../../utils/constants'
import { ApprovalBadge, ModeBadge, SeverityBadge, StatusBadge, WorkStatusBadge } from '../../components/Badges'
import { ErrorBanner, LoadingSpinner } from '../../components/Common'
import { IncidentMap } from '../../components/IncidentMap'
import { useToast } from '../../contexts/ToastContext'

interface CitizenDetailResponse {
  incident: Incident
  updates: IncidentUpdate[]
  work_orders: WorkOrder[]
  ai_overview?: {
    mode: string
    status: string
    summary: string
    severity: string | null
    department_name: string | null
    duplicates_found: number
    fallback_used: boolean
    finished_at: string | null
  }
}

export function CitizenComplaintDetailPage() {
  const { id } = useParams<{ id: string }>()
  const toast = useToast()
  const [data, setData] = useState<CitizenDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retrying, setRetrying] = useState(false)

  const load = async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<CitizenDetailResponse>(`/incidents/${id}`)
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load complaint details.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const retryInvestigation = async () => {
    if (!id) return
    setRetrying(true)
    try {
      await api.post(`/incidents/${id}/investigate`)
      toast.success('AI investigation completed')
      await load()
    } catch (err) {
      toast.error('Investigation failed', err instanceof Error ? err.message : undefined)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <AppLayout portal="citizen">
      <Link to="/citizen/complaints" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#101828] mb-4">
        <ArrowLeft className="w-4 h-4" />
        Back to My Complaints
      </Link>

      {loading ? (
        <LoadingSpinner label="Loading complaint details..." />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Complaint not found.'} onRetry={load} />
      ) : (
        <div className="space-y-6">
          {/* Header */}
          <div className="card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-[#64748B]">ID: {shortId(data.incident.id)}</p>
                <h1 className="text-2xl font-bold text-[#101828] mt-1">{data.incident.title}</h1>
                <p className="text-sm text-[#64748B] mt-1">
                  {CATEGORY_LABEL[data.incident.category] || data.incident.category} · Submitted {formatDate(data.incident.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <SeverityBadge severity={data.incident.severity} />
                <StatusBadge status={data.incident.status} />
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Left column */}
            <div className="lg:col-span-7 space-y-6">
              <div className="card p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#101828]">Citizen-Submitted Facts</h2>
                <p className="text-sm text-[#101828] whitespace-pre-wrap leading-relaxed">{data.incident.description}</p>
                {data.incident.additional_info && (
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
                    <strong className="text-[#101828]">Additional info:</strong> {data.incident.additional_info}
                  </div>
                )}
                {data.incident.image_signed_url && (
                  <div>
                    <p className="text-xs font-medium text-[#64748B] mb-2">Uploaded photograph</p>
                    <img
                      src={data.incident.image_signed_url}
                      alt={data.incident.title}
                      className="rounded-lg border border-[#E2E8F0] max-h-80 w-full object-contain bg-slate-50"
                    />
                  </div>
                )}
              </div>

              {/* AI Summary */}
              <div className="card p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="w-5 h-5 text-[#0F766E]" />
                    <h2 className="text-base font-semibold text-[#101828]">AI Investigation Summary</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    {(data.ai_overview || data.incident.ai_mode) && (
                      <ModeBadge
                        mode={data.ai_overview?.mode || data.incident.ai_mode}
                        fallback={data.ai_overview?.fallback_used}
                      />
                    )}
                    {data.incident.status === 'submitted' && (
                      <button
                        type="button"
                        onClick={retryInvestigation}
                        disabled={retrying}
                        className="btn-secondary text-xs py-1.5 px-2.5"
                      >
                        {retrying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        Run Investigation
                      </button>
                    )}
                  </div>
                </div>

                {data.incident.ai_summary ? (
                  <>
                    <p className="text-sm text-[#101828] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3.5">
                      {data.incident.ai_summary}
                    </p>
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                        <span className="text-[#64748B]">Recommended Department (Simulated)</span>
                        <p className="font-semibold text-[#101828] mt-0.5">
                          {data.incident.department_name || data.ai_overview?.department_name || 'Pending'}
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                        <span className="text-[#64748B]">Potential Duplicates Flagged</span>
                        <p className="font-semibold text-[#101828] mt-0.5">
                          {data.ai_overview?.duplicates_found ?? 0} nearby report(s)
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#64748B]">
                    AI investigation has not completed yet. Click &ldquo;Run Investigation&rdquo; to trigger analysis.
                  </p>
                )}
              </div>

              {/* Map */}
              <div className="card p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#0F766E]" />
                  <h2 className="text-base font-semibold text-[#101828]">Location</h2>
                </div>
                {data.incident.address && <p className="text-sm text-[#64748B]">{data.incident.address}</p>}
                <IncidentMap incidents={[data.incident]} height="h-64" linkPrefix="/citizen/complaints" />
              </div>
            </div>

            {/* Right column */}
            <div className="lg:col-span-5 space-y-6">
              {/* Work order status */}
              {data.work_orders.length > 0 && (
                <div className="card p-6 space-y-3">
                  <h2 className="text-base font-semibold text-[#101828]">Work Order Progress</h2>
                  {data.work_orders.map((wo) => (
                    <div key={wo.id} className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <ApprovalBadge status={wo.approval_status} />
                        <WorkStatusBadge status={wo.work_status} />
                      </div>
                      <p className="text-[#101828]">
                        <strong>Department:</strong> {wo.department_name || 'Unassigned'}
                      </p>
                      <p className="text-[#101828]">
                        <strong>Demo Team:</strong> {wo.team_name || 'Pending assignment'}
                      </p>
                      {wo.completion_notes && (
                        <div className="pt-2 border-t border-[#E2E8F0]">
                          <p className="font-semibold text-[#0F766E] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Completion Notes
                          </p>
                          <p className="text-[#101828] mt-1">{wo.completion_notes}</p>
                        </div>
                      )}
                      {wo.completion_image_signed_url && (
                        <div className="pt-2">
                          <p className="font-medium text-[#64748B] mb-1">Resolution Evidence</p>
                          <img
                            src={wo.completion_image_signed_url}
                            alt="Resolution evidence"
                            className="rounded-lg border border-[#E2E8F0] max-h-48 w-full object-contain bg-white"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Timeline */}
              <div className="card p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#101828]">Complaint Timeline</h2>
                <div className="relative pl-5 space-y-4 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-[#E2E8F0]">
                  {data.updates.map((u) => (
                    <div key={u.id} className="relative">
                      <span className="absolute -left-5 top-1 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#14B8A6]" />
                      <p className="text-sm text-[#101828]">{u.message}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5 capitalize">
                        {u.actor_type} · {formatDate(u.created_at)}
                      </p>
                      {u.image_signed_url && (
                        <img
                          src={u.image_signed_url}
                          alt="Update attachment"
                          className="mt-2 rounded-lg border border-[#E2E8F0] max-h-40 object-contain"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
