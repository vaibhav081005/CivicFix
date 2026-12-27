import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Loader2,
  Percent,
  Search,
  Sparkles,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart } from 'recharts'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { AgentLog, Incident, WorkOrder } from '../../types'
import { CATEGORY_LABEL, formatDate } from '../../utils/constants'
import { SeverityBadge, StatusBadge } from '../../components/Badges'
import { ErrorBanner, SkeletonCard, StatCard } from '../../components/Common'
import { IncidentMap } from '../../components/IncidentMap'
import { useToast } from '../../contexts/ToastContext'

interface AdminStats {
  total_complaints: number
  new_complaints: number
  under_investigation: number
  awaiting_approval: number
  critical_issues: number
  pending_approvals: number
  active_work_orders: number
  resolved_complaints: number
  resolution_rate: number
  sla_overdue_count?: number
}

interface TrendPoint {
  date: string
  submitted: number
  resolved: number
}

interface DistResponse {
  categories: Array<{ category: string; label: string; count: number }>
  departments: Array<{ department: string; count: number }>
}

export function AdminDashboard() {
  const toast = useToast()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [trends, setTrends] = useState<TrendPoint[]>([])
  const [dist, setDist] = useState<DistResponse | null>(null)
  const [recent, setRecent] = useState<Incident[]>([])
  const [pendingWos, setPendingWos] = useState<WorkOrder[]>([])
  const [activity, setActivity] = useState<AgentLog[]>([])
  const [loading, setLoading] = useState(true)
  const [batchBusy, setBatchBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const investigateAllPending = async () => {
    setBatchBusy(true)
    try {
      const res = await api.post<{ processed: number }>('/agent/investigate-pending?limit=10')
      toast.success(
        'Batch AI triage complete',
        `Investigated ${res.processed} submitted complaint(s) and updated dashboard analytics.`,
      )
      await load()
    } catch (err) {
      toast.error('Batch triage failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBatchBusy(false)
    }
  }

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [s, t, d, inc, wo, act] = await Promise.all([
        api.get<AdminStats>('/dashboard/stats'),
        api.get<{ items: TrendPoint[] }>('/dashboard/trends?days=14'),
        api.get<DistResponse>('/dashboard/category-distribution'),
        api.get<{ items: Incident[] }>('/incidents?limit=25'),
        api.get<{ items: WorkOrder[] }>('/work-orders?approval_status=pending&limit=5'),
        api.get<{ items: AgentLog[] }>('/agent/activity?limit=8'),
      ])
      setStats(s)
      setTrends(t.items)
      setDist(d)
      setRecent(inc.items)
      setPendingWos(wo.items)
      setActivity(act.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load command center data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const critical = recent.filter((i) => i.severity === 'critical' && i.status !== 'resolved')

  return (
    <AppLayout portal="admin">
      <div className="hero-banner p-6 sm:p-7 text-white flex flex-wrap items-center justify-between gap-4 mb-6 relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#14B8A6]/20 blur-3xl" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-teal-300">
            <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6] animate-pulse" />
            Live Operations Overview
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">Municipal Command Center</h1>
          <p className="text-sm text-slate-300 mt-1">
            Real-time database telemetry across complaints, AI investigations, and demonstration teams.
          </p>
        </div>
        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          {(stats?.new_complaints ?? 0) > 0 && (
            <button
              type="button"
              onClick={investigateAllPending}
              disabled={batchBusy}
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-sm font-medium text-sm px-4 py-2.5 rounded-lg transition-all disabled:opacity-60"
            >
              {batchBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#2DD4BF]" />}
              {batchBusy ? 'Triaging...' : `Investigate All Pending (${stats?.new_complaints})`}
            </button>
          )}
          <Link
            to="/admin/work-orders"
            className="inline-flex items-center gap-2 bg-[#14B8A6] hover:bg-[#0D9488] text-[#0B1220] font-semibold text-sm px-4 py-2.5 rounded-lg shadow-[0_0_20px_rgba(20,184,166,0.35)] transition-all"
          >
            <ClipboardCheck className="w-4 h-4" />
            Review Work Orders ({stats?.pending_approvals ?? 0})
          </Link>
        </div>
      </div>

      {error && <div className="mb-6"><ErrorBanner message={error} onRetry={load} /></div>}

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {loading || !stats ? (
          Array.from({ length: 8 }).map((_, idx) => <SkeletonCard key={idx} />)
        ) : (
          <>
            <StatCard label="Total Complaints" value={stats.total_complaints} icon={FileText} accent="navy" />
            <StatCard label="New Complaints" value={stats.new_complaints} icon={Clock} accent="navy" />
            <StatCard label="Under Investigation" value={stats.under_investigation} icon={Search} accent="orange" />
            <StatCard
              label="Critical Issues"
              value={stats.critical_issues}
              hint={stats.sla_overdue_count ? `${stats.sla_overdue_count} overdue SLA (demo)` : undefined}
              icon={AlertTriangle}
              accent="red"
            />
            <StatCard label="Pending Approvals" value={stats.pending_approvals} icon={ClipboardCheck} accent="orange" />
            <StatCard label="Active Work Orders" value={stats.active_work_orders} icon={Activity} accent="teal" />
            <StatCard label="Resolved Complaints" value={stats.resolved_complaints} icon={CheckCircle2} accent="teal" />
            <StatCard label="Resolution Rate" value={`${stats.resolution_rate}%`} icon={Percent} accent="teal" />
          </>
        )}
      </div>

      {/* Critical alerts */}
      {critical.length > 0 && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-[#DC2626] font-semibold text-sm mb-2">
            <AlertTriangle className="w-4 h-4" />
            Critical Issue Alerts ({critical.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {critical.map((c) => (
              <Link
                key={c.id}
                to={`/admin/incidents/${c.id}`}
                className="text-xs bg-white border border-red-200 rounded-lg px-3 py-1.5 font-medium text-[#101828] hover:border-[#DC2626]"
              >
                {c.title}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Charts row */}
      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-[#101828] mb-4">14-Day Submission &amp; Resolution Trend</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Line type="monotone" dataKey="submitted" stroke="#172554" strokeWidth={2} dot={false} name="Submitted" />
                <Line type="monotone" dataKey="resolved" stroke="#14B8A6" strokeWidth={2} dot={false} name="Resolved" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-semibold text-[#101828] mb-4">Complaints by Category</h2>
          <div className="h-60">
            {dist && dist.categories.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dist.categories} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0F766E" radius={[0, 4, 4, 0]} name="Complaints" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                No complaints recorded yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Map + Pending Approvals */}
      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-7 card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">Live Issue Map</h2>
            <Link to="/admin/map" className="text-xs font-medium text-[#0F766E] hover:underline">
              Full map →
            </Link>
          </div>
          <IncidentMap incidents={recent} height="h-72" linkPrefix="/admin/incidents" />
        </div>

        <div className="lg:col-span-5 card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">Pending Work-Order Approvals</h2>
            <Link to="/admin/work-orders" className="text-xs font-medium text-[#0F766E] hover:underline">
              View all →
            </Link>
          </div>
          {pendingWos.length === 0 ? (
            <p className="text-xs text-[#64748B] py-8 text-center">No work orders currently awaiting approval.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {pendingWos.map((wo) => (
                <Link
                  key={wo.id}
                  to={`/admin/incidents/${wo.incident_id}`}
                  className="block py-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-[#101828] truncate">
                      {wo.incident_title || 'Civic complaint'}
                    </p>
                    <SeverityBadge severity={wo.priority} />
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5 truncate">
                    {wo.department_name || 'Unassigned'} · {wo.team_name || 'No team'}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent complaints + AI activity */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">Recent Complaints</h2>
            <Link to="/admin/incidents" className="text-xs font-medium text-[#0F766E] hover:underline">
              Manage all →
            </Link>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {recent.slice(0, 6).map((inc) => (
              <Link
                key={inc.id}
                to={`/admin/incidents/${inc.id}`}
                className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50 -mx-2 px-2 rounded-lg"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#101828] truncate">{inc.title}</p>
                  <p className="text-xs text-[#64748B]">
                    {CATEGORY_LABEL[inc.category] || inc.category} · {formatDate(inc.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <SeverityBadge severity={inc.severity} />
                  <StatusBadge status={inc.status} />
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-[#101828]">Recent AI Agent Activity</h2>
          </div>
          {activity.length === 0 ? (
            <p className="text-xs text-[#64748B] py-8 text-center">No agent tool executions logged yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {activity.map((log) => (
                <div key={log.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium text-[#101828]">{log.tool_name}</span>
                    <span
                      className={`capitalize font-medium ${
                        log.execution_status === 'success'
                          ? 'text-[#0F766E]'
                          : log.execution_status === 'error'
                          ? 'text-[#DC2626]'
                          : 'text-[#F59E0B]'
                      }`}
                    >
                      {log.execution_status}
                    </span>
                  </div>
                  <p className="text-[#64748B] truncate mt-0.5">{log.incident_title || log.action}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
