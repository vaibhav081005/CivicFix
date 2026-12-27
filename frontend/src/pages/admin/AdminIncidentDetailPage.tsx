import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  GitMerge,
  Loader2,
  Printer,
  RefreshCw,
  ShieldAlert,
  Upload,
  XCircle,
} from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type {
  AgentLog,
  AgentRun,
  Department,
  DuplicateMatch,
  Incident,
  IncidentUpdate,
  Team,
  WorkOrder,
} from '../../types'
import { CATEGORY_LABEL, formatDate, shortId } from '../../utils/constants'
import { ApprovalBadge, ModeBadge, SeverityBadge, SlaBadge, StatusBadge, WorkStatusBadge } from '../../components/Badges'
import { ConfirmModal, ErrorBanner, LoadingSpinner } from '../../components/Common'
import { AgentTimeline } from '../../components/AgentTimeline'
import { IncidentMap } from '../../components/IncidentMap'
import { useToast } from '../../contexts/ToastContext'

interface AdminDetail {
  incident: Incident
  updates: IncidentUpdate[]
  work_orders: WorkOrder[]
  latest_agent_run: AgentRun | null
  duplicate_count: number
}

export function AdminIncidentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const toast = useToast()

  const [detail, setDetail] = useState<AdminDetail | null>(null)
  const [logs, setLogs] = useState<AgentLog[]>([])
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Work order approval/reject/update state
  const [selectedTeamId, setSelectedTeamId] = useState<string>('')
  const [approvalNote, setApprovalNote] = useState('')
  const [rejectOpen, setRejectOpen] = useState<WorkOrder | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [completionNotes, setCompletionNotes] = useState('')
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null)
  const [overrideSeverity, setOverrideSeverity] = useState('')
  const [overrideDeptId, setOverrideDeptId] = useState('')
  const [overrideMessage, setOverrideMessage] = useState('')

  const load = async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const [det, lg, dup, depts, tms] = await Promise.all([
        api.get<AdminDetail>(`/incidents/${id}`),
        api.get<{ runs: AgentRun[]; logs: AgentLog[] }>(`/incidents/${id}/logs`),
        api.get<{ items: DuplicateMatch[] }>(`/incidents/${id}/duplicates`),
        api.get<{ items: Department[] }>('/departments'),
        api.get<{ items: Team[] }>('/teams'),
      ])
      setDetail(det)
      setLogs(lg.logs)
      setDuplicates(dup.items)
      setDepartments(depts.items)
      setTeams(tms.items)
      const latestWo = det.work_orders[0]
      if (latestWo?.team_id) setSelectedTeamId(latestWo.team_id)
      setOverrideSeverity(det.incident.severity || '')
      setOverrideDeptId(det.incident.department_id || '')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incident.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const runAgent = async () => {
    if (!id) return
    setBusy(true)
    try {
      await api.post(`/incidents/${id}/investigate`)
      toast.success('AI investigation completed')
      await load()
    } catch (err) {
      toast.error('Investigation failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const approveWo = async (wo: WorkOrder) => {
    setBusy(true)
    try {
      await api.post(`/work-orders/${wo.id}/approve`, {
        team_id: selectedTeamId || wo.team_id || undefined,
        note: approvalNote.trim() || undefined,
      })
      toast.success('Work order approved', 'Status updated and citizen notified.')
      setApprovalNote('')
      await load()
    } catch (err) {
      toast.error('Approval failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const confirmReject = async () => {
    if (!rejectOpen || rejectReason.trim().length < 5) {
      toast.error('Please enter a rejection reason (at least 5 characters).')
      return
    }
    setBusy(true)
    try {
      await api.post(`/work-orders/${rejectOpen.id}/reject`, {
        rejection_reason: rejectReason.trim(),
      })
      toast.success('Work order rejected')
      setRejectOpen(null)
      setRejectReason('')
      await load()
    } catch (err) {
      toast.error('Rejection failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const advanceWorkOrder = async (wo: WorkOrder, nextStatus: 'assigned' | 'in_progress' | 'completed') => {
    setBusy(true)
    try {
      let evidencePath: string | undefined
      if (nextStatus === 'completed' && evidenceFile) {
        const up = await api.upload<{ image_url: string }>('/incidents/upload-image', evidenceFile)
        evidencePath = up.image_url
      }
      await api.patch(`/work-orders/${wo.id}/status`, {
        work_status: nextStatus,
        team_id: selectedTeamId || undefined,
        note:
          nextStatus === 'completed'
            ? completionNotes.trim() || 'Marked completed by administrator.'
            : `Work status updated to ${nextStatus.replace('_', ' ')}.`,
        completion_notes: nextStatus === 'completed' ? completionNotes.trim() || undefined : undefined,
        completion_image_url: evidencePath,
      })
      toast.success('Work order updated', `Status is now ${nextStatus.replace('_', ' ')}.`)
      setEvidenceFile(null)
      setCompletionNotes('')
      await load()
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const reviewDuplicate = async (matchId: string, reviewStatus: 'confirmed_duplicate' | 'not_duplicate') => {
    if (!id) return
    try {
      await api.patch(`/incidents/${id}/duplicates/${matchId}`, { review_status: reviewStatus })
      toast.success('Duplicate review saved')
      await load()
    } catch (err) {
      toast.error('Failed to update duplicate status', err instanceof Error ? err.message : undefined)
    }
  }

  const saveManualOverride = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id) return
    const payload: Record<string, string> = {}
    if (overrideSeverity && overrideSeverity !== (detail?.incident.severity || '')) {
      payload.severity = overrideSeverity
    }
    if (overrideDeptId && overrideDeptId !== (detail?.incident.department_id || '')) {
      payload.department_id = overrideDeptId
    }
    if (overrideMessage.trim()) payload.message = overrideMessage.trim()
    if (Object.keys(payload).length === 0) {
      toast.info('Nothing changed', 'Update severity, department, or enter a public note first.')
      return
    }
    setBusy(true)
    try {
      await api.patch(`/incidents/${id}`, payload)
      toast.success('Incident updated', 'Changes saved and citizen notified if a note was added.')
      setOverrideMessage('')
      await load()
    } catch (err) {
      toast.error('Override failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const runResult = detail?.latest_agent_run?.result
  const analysis = runResult?.analysis
  const severityInfo = runResult?.severity
  const activeWo = detail?.work_orders[0]

  // Keep latest run logs neatly separated
  const latestRunLogs = detail?.latest_agent_run
    ? logs.filter((l) => l.run_id === detail.latest_agent_run!.id)
    : logs

  return (
    <AppLayout portal="admin">
      <Link to="/admin/incidents" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#101828] mb-4">
        <ArrowLeft className="w-4 h-4" />
        Back to Incidents
      </Link>

      {loading ? (
        <LoadingSpinner label="Loading AI Investigation Center..." />
      ) : error || !detail ? (
        <ErrorBanner message={error || 'Incident not found.'} onRetry={load} />
      ) : (
        <div className="space-y-6">
          {/* Header */}
          <div className="card p-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span className="font-mono">ID: {shortId(detail.incident.id)}</span>
                <span>·</span>
                <span>{CATEGORY_LABEL[detail.incident.category] || detail.incident.category}</span>
                {detail.incident.is_demo_data && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                    Simulated Seed Record
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-bold text-[#101828] mt-1">{detail.incident.title}</h1>
              <p className="text-xs text-[#64748B] mt-1">
                Submitted by {detail.incident.citizen_name} on {formatDate(detail.incident.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={detail.incident.severity} />
              <SlaBadge sla={detail.incident.sla} />
              <StatusBadge status={detail.incident.status} />
              {detail.latest_agent_run && (
                <ModeBadge mode={runResult?.effective_mode || detail.latest_agent_run.mode} fallback={runResult?.fallback_used} />
              )}
              <button type="button" onClick={() => window.print()} className="btn-secondary text-xs print:hidden">
                <Printer className="w-3.5 h-3.5" />
                Print Brief
              </button>
              {!['resolved', 'rejected'].includes(detail.incident.status) && (
                <button type="button" onClick={runAgent} disabled={busy} className="btn-secondary text-xs">
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {detail.latest_agent_run ? 'Re-run AI Agent' : 'Run AI Agent'}
                </button>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* LEFT: Citizen Facts + AI Observations + Duplicates + Tool Logs */}
            <div className="lg:col-span-7 space-y-6">
              {/* 1. Citizen-submitted facts */}
              <div className="card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#101828]">1. Facts Submitted by Citizen</h2>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-[#64748B]">
                    Unverified Input
                  </span>
                </div>
                <p className="text-sm text-[#101828] whitespace-pre-wrap leading-relaxed">
                  {detail.incident.description}
                </p>
                {detail.incident.address && (
                  <p className="text-xs text-[#64748B]">
                    <strong className="text-[#101828]">Address:</strong> {detail.incident.address}
                  </p>
                )}
                {detail.incident.image_signed_url && (
                  <img
                    src={detail.incident.image_signed_url}
                    alt={detail.incident.title}
                    className="rounded-lg border border-[#E2E8F0] max-h-72 w-full object-contain bg-slate-50"
                  />
                )}
                <IncidentMap incidents={[detail.incident]} height="h-56" linkPrefix="/admin/incidents" />
              </div>

              {/* 2. AI Observations */}
              <div className="card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="w-5 h-5 text-[#0F766E]" />
                    <h2 className="text-base font-semibold text-[#101828]">2. AI Investigation Findings</h2>
                  </div>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-teal-50 text-[#0F766E] border border-teal-200">
                    AI Observation
                  </span>
                </div>

                {!analysis ? (
                  <p className="text-sm text-[#64748B]">
                    No investigation findings yet. Click &ldquo;Run AI Agent&rdquo; above to investigate.
                  </p>
                ) : (
                  <div className="space-y-4 text-sm">
                    <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-[#101828]">{detail.incident.ai_summary}</p>
                      <p className="text-xs text-[#64748B] mt-2">
                        <strong>Confidence:</strong> {Math.round((analysis.confidence ?? 0) * 100)}% ·{' '}
                        <strong>Image analyzed:</strong> {analysis.image_analyzed ? 'Yes' : 'No (text only)'}
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                        <span className="text-[#64748B]">Identified Category</span>
                        <p className="font-semibold text-[#101828] mt-0.5">
                          {CATEGORY_LABEL[analysis.suggested_category || ''] || analysis.suggested_category}
                        </p>
                      </div>
                      <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                        <span className="text-[#64748B]">Visible Damage Level</span>
                        <p className="font-semibold text-[#101828] mt-0.5 capitalize">
                          {analysis.visible_damage_level || 'unknown'}
                        </p>
                      </div>
                    </div>

                    {analysis.safety_indicators && analysis.safety_indicators.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-[#101828] mb-1.5">Detected Safety Indicators</p>
                        <div className="flex flex-wrap gap-1.5">
                          {analysis.safety_indicators.map((ind) => (
                            <span key={ind} className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                              {ind.replace(/_/g, ' ')}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {analysis.missing_information && analysis.missing_information.length > 0 && (
                      <div className="p-3 rounded-lg bg-slate-50 border border-[#E2E8F0] text-xs space-y-1">
                        <p className="font-semibold text-[#101828]">Missing Information / Data Gaps</p>
                        <ul className="list-disc pl-4 text-[#64748B] space-y-0.5">
                          {analysis.missing_information.map((gap) => (
                            <li key={gap}>{gap}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {analysis.uncertainty_explanation && (
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{analysis.uncertainty_explanation}</span>
                      </div>
                    )}

                    {runResult?.department && (
                      <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1">
                        <p className="font-semibold text-[#101828]">
                          Recommended Department (Simulated):{' '}
                          <span className="text-[#0F766E]">{runResult.department.department_name || 'None'}</span>
                        </p>
                        <p className="text-[#64748B]">{runResult.department.reason}</p>
                        {runResult.department.alternative_department_name && (
                          <p className="text-[#64748B]">
                            Alternative: <strong className="text-[#101828]">{runResult.department.alternative_department_name}</strong>
                          </p>
                        )}
                      </div>
                    )}

                    {runResult?.teams && runResult.teams.length > 0 && (
                      <div className="p-3.5 rounded-lg bg-white border border-[#E2E8F0] text-xs space-y-2">
                        <p className="font-semibold text-[#101828]">Ranked Demonstration Teams</p>
                        <div className="divide-y divide-[#E2E8F0]">
                          {runResult.teams.map((tm) => (
                            <div key={tm.team_id} className="py-1.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-medium text-[#101828]">{tm.team_name}</span>
                                <span className="text-[#64748B] ml-2">
                                  ({tm.availability}{tm.distance_km !== null ? ` · ${tm.distance_km} km` : ''})
                                </span>
                              </div>
                              <span className="font-mono font-semibold text-[#0F766E] shrink-0">
                                {tm.score} pts
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {severityInfo && (
                      <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#101828]">
                            Backend Severity Calculation ({severityInfo.rule_version})
                          </span>
                          <span className="font-mono font-bold text-[#101828]">Score: {severityInfo.score}</span>
                        </div>
                        <p className="text-[#64748B]">{severityInfo.explanation}</p>
                        <div className="space-y-1 pt-1">
                          {severityInfo.factors.map((f) => (
                            <div key={f.factor} className="flex items-start justify-between gap-3">
                              <span className="text-[#64748B]">{f.reason}</span>
                              <span className="font-mono font-semibold text-[#0F766E] shrink-0">+{f.points}</span>
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] italic text-slate-400 pt-1">{severityInfo.disclaimer}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Duplicate Candidates */}
              <div className="card p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <GitMerge className="w-5 h-5 text-[#172554]" />
                  <h2 className="text-base font-semibold text-[#101828]">
                    3. Duplicate Candidates ({duplicates.length})
                  </h2>
                </div>
                {duplicates.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    No nearby duplicate candidates met the configured threshold.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {duplicates.map((m) => (
                      <div key={m.id} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 font-semibold text-[#101828]">
                            {m.distance_meters !== null ? `${Math.round(m.distance_meters)} m apart` : 'Distance unverified'}
                            <span className="text-[#64748B]">·</span>
                            <span className="text-[#64748B] font-normal">{m.match_reason}</span>
                          </span>
                          <span className="font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            {Math.round(Number(m.similarity_score) * 100)}% match
                          </span>
                        </div>

                        {/* Side-by-side comparison */}
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] space-y-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#0F766E]">
                              Current Complaint
                            </span>
                            <p className="text-xs font-semibold text-[#101828]">{detail.incident.title}</p>
                            <p className="text-[11px] text-[#64748B] line-clamp-2">{detail.incident.description}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {detail.incident.address || 'No address'} · {detail.incident.status}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] space-y-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#172554]">
                              Matched Candidate
                            </span>
                            <Link
                              to={`/admin/incidents/${m.matched_incident_id}`}
                              className="text-xs font-semibold text-[#0F766E] hover:underline block"
                            >
                              {m.matched_incident?.title || shortId(m.matched_incident_id)}
                            </Link>
                            {m.matched_incident?.description && (
                              <p className="text-[11px] text-[#64748B] line-clamp-2">{m.matched_incident.description}</p>
                            )}
                            <p className="text-[11px] text-[#64748B]">
                              {m.matched_incident?.address || 'No address'} · {m.matched_incident?.status || '—'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] uppercase tracking-wider font-medium text-[#64748B]">
                            Review status: <strong className="text-[#101828]">{m.review_status.replace('_', ' ')}</strong>
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => reviewDuplicate(m.id, 'confirmed_duplicate')}
                              className="btn-secondary text-[11px] py-1 px-2.5"
                            >
                              Confirm Duplicate
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewDuplicate(m.id, 'not_duplicate')}
                              className="btn-secondary text-[11px] py-1 px-2.5"
                            >
                              Not Duplicate
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Agent Tool Execution Timeline */}
              <div className="card p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#101828]">4. Agent Tool Execution Log</h2>
                <AgentTimeline
                  logs={latestRunLogs}
                  pendingApproval={activeWo?.approval_status === 'pending'}
                />
              </div>
            </div>

            {/* RIGHT: Human Decisions (Work Order Approval + Status Progression + Timeline) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#101828]">Human Decision &amp; Work Order</h2>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#172554]/10 text-[#172554]">
                    Admin Controlled
                  </span>
                </div>

                {!activeWo ? (
                  <p className="text-sm text-[#64748B]">
                    No work order created yet. Run the AI agent to prepare a proposed work order.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#64748B]">WO-{shortId(activeWo.id)}</span>
                        <div className="flex items-center gap-1.5">
                          <ApprovalBadge status={activeWo.approval_status} />
                          <WorkStatusBadge status={activeWo.work_status} />
                        </div>
                      </div>
                      <p className="text-sm text-[#101828]">{activeWo.task_description}</p>
                      <p className="text-[#64748B]">
                        <strong className="text-[#101828]">Department (Simulated):</strong>{' '}
                        {activeWo.department_name || departments.find((d) => d.id === activeWo.department_id)?.name || 'Unassigned'}
                      </p>
                      {activeWo.rejection_reason && (
                        <div className="p-2 rounded bg-red-50 border border-red-200 text-[#DC2626]">
                          <strong>Rejection reason:</strong> {activeWo.rejection_reason}
                        </div>
                      )}
                    </div>

                    {/* Team selector */}
                    {activeWo.work_status !== 'completed' && activeWo.work_status !== 'cancelled' && (
                      <div>
                        <label className="label" htmlFor="teamSelect">Assigned demonstration team</label>
                        <select
                          id="teamSelect"
                          className="input"
                          value={selectedTeamId}
                          onChange={(e) => setSelectedTeamId(e.target.value)}
                        >
                          <option value="">Select a demo team...</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.team_name} ({t.availability}) — {t.department_name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Pending approval actions */}
                    {activeWo.approval_status === 'pending' && (
                      <div className="space-y-3">
                        <input
                          type="text"
                          className="input"
                          placeholder="Optional approval note for the citizen..."
                          value={approvalNote}
                          onChange={(e) => setApprovalNote(e.target.value)}
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => approveWo(activeWo)}
                            disabled={busy}
                            className="btn-primary flex-1"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve Work Order
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectOpen(activeWo)}
                            disabled={busy}
                            className="btn-danger"
                          >
                            <XCircle className="w-4 h-4" />
                            Reject
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Approved work order progression */}
                    {activeWo.approval_status === 'approved' && activeWo.work_status !== 'completed' && (
                      <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                        {activeWo.work_status === 'pending' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => advanceWorkOrder(activeWo, 'assigned')}
                            className="btn-primary w-full"
                          >
                            Assign Selected Demo Team
                          </button>
                        )}
                        {activeWo.work_status === 'assigned' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => advanceWorkOrder(activeWo, 'in_progress')}
                            className="btn-primary w-full"
                          >
                            Start Work (Mark In Progress)
                          </button>
                        )}
                        {activeWo.work_status === 'in_progress' && (
                          <div className="space-y-3">
                            <textarea
                              className="input min-h-[80px]"
                              placeholder="Resolution / completion verification notes..."
                              value={completionNotes}
                              onChange={(e) => setCompletionNotes(e.target.value)}
                            />
                            <label className="flex items-center gap-2 text-xs text-[#64748B] cursor-pointer p-2.5 border border-dashed border-[#CBD5E1] rounded-lg hover:border-[#14B8A6]">
                              <Upload className="w-4 h-4 text-[#0F766E]" />
                              <span className="truncate">
                                {evidenceFile ? evidenceFile.name : 'Upload resolution evidence photo (optional)'}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                              />
                            </label>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => advanceWorkOrder(activeWo, 'completed')}
                              className="btn-primary w-full"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Complete Work Order &amp; Resolve
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Completed evidence */}
                    {activeWo.work_status === 'completed' && (
                      <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs space-y-2">
                        <p className="font-semibold text-[#0F766E]">Completed &amp; Verified (Demo)</p>
                        {activeWo.completion_notes && <p className="text-[#101828]">{activeWo.completion_notes}</p>}
                        {activeWo.completion_image_signed_url && (
                          <img
                            src={activeWo.completion_image_signed_url}
                            alt="Completion evidence"
                            className="rounded-lg border border-teal-200 max-h-48 w-full object-contain bg-white"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Manual Admin Override / Public Update */}
              <form onSubmit={saveManualOverride} className="card p-6 space-y-3 print:hidden">
                <h2 className="text-base font-semibold text-[#101828]">Manual Override &amp; Citizen Update</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="ovSev">Severity</label>
                    <select id="ovSev" className="input" value={overrideSeverity} onChange={(e) => setOverrideSeverity(e.target.value)}>
                      <option value="">Unchanged</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="ovDept">Department</label>
                    <select id="ovDept" className="input" value={overrideDeptId} onChange={(e) => setOverrideDeptId(e.target.value)}>
                      <option value="">Unchanged</option>
                      {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="ovMsg">Public update message (notifies citizen)</label>
                  <input
                    id="ovMsg"
                    className="input"
                    placeholder="e.g., Inspection scheduled for tomorrow morning."
                    value={overrideMessage}
                    onChange={(e) => setOverrideMessage(e.target.value)}
                  />
                </div>
                <button type="submit" disabled={busy} className="btn-secondary w-full text-xs">
                  Save Override / Post Update
                </button>
              </form>

              {/* Complaint Timeline */}
              <div className="card p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#101828]">Audit Timeline</h2>
                <div className="relative pl-5 space-y-4 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-[#E2E8F0]">
                  {detail.updates.map((u) => (
                    <div key={u.id} className="relative">
                      <span className="absolute -left-5 top-1 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#14B8A6]" />
                      <p className="text-sm text-[#101828]">{u.message}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5 capitalize">
                        {u.actor_type} · {formatDate(u.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(rejectOpen)}
        title="Reject Work Order"
        description="A rejection reason is required and will be recorded permanently on the complaint timeline."
        confirmLabel="Reject Work Order"
        danger
        loading={busy}
        onCancel={() => setRejectOpen(null)}
        onConfirm={confirmReject}
      >
        <textarea
          className="input min-h-[90px]"
          placeholder="Explain why this work order is being rejected..."
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </ConfirmModal>
    </AppLayout>
  )
}
