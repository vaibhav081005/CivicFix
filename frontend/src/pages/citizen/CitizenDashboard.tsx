import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, FilePlus2, ListChecks, Search } from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { Incident } from '../../types'
import { EmptyState, ErrorBanner, SkeletonCard, StatCard } from '../../components/Common'
import { SeverityBadge, StatusBadge } from '../../components/Badges'
import { CATEGORY_LABEL, formatDate } from '../../utils/constants'

interface CitizenStats {
  total_complaints: number
  pending_complaints: number
  investigating_complaints: number
  active_complaints: number
  resolved_complaints: number
  rejected_complaints: number
}

export function CitizenDashboard() {
  const [stats, setStats] = useState<CitizenStats | null>(null)
  const [recent, setRecent] = useState<Incident[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [s, list] = await Promise.all([
        api.get<CitizenStats>('/dashboard/stats'),
        api.get<{ items: Incident[] }>('/incidents?limit=6'),
      ])
      setStats(s)
      setRecent(list.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <AppLayout portal="citizen">
      <div className="hero-banner p-6 sm:p-7 text-white flex flex-wrap items-center justify-between gap-4 mb-6 relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 w-52 h-52 rounded-full bg-[#14B8A6]/20 blur-3xl" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-teal-300">
            Citizen Workspace
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">Citizen Dashboard</h1>
          <p className="text-sm text-slate-300 mt-1">
            Submit civic reports with photos or voice, and track transparent AI triage updates.
          </p>
        </div>
        <Link
          to="/citizen/report"
          className="relative z-10 inline-flex items-center gap-2 bg-[#14B8A6] hover:bg-[#0D9488] text-[#0B1220] font-semibold text-sm px-5 py-2.5 rounded-lg shadow-[0_0_20px_rgba(20,184,166,0.35)] transition-all"
        >
          <FilePlus2 className="w-4 h-4" />
          Report an Issue
        </Link>
      </div>

      {error && <div className="mb-6"><ErrorBanner message={error} onRetry={load} /></div>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {loading || !stats ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          <>
            <StatCard label="Total Submitted" value={stats.total_complaints} icon={ListChecks} accent="navy" />
            <StatCard label="Pending Review" value={stats.pending_complaints} icon={Clock} accent="orange" />
            <StatCard label="Investigating" value={stats.investigating_complaints} icon={Search} accent="navy" />
            <StatCard label="In Progress" value={stats.active_complaints} icon={Clock} accent="teal" />
            <StatCard label="Resolved" value={stats.resolved_complaints} icon={CheckCircle2} accent="teal" />
          </>
        )}
      </div>

      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-[#101828]">Recent Complaints</h2>
        <Link to="/citizen/complaints" className="text-xs font-medium text-[#0F766E] hover:underline">
          View all →
        </Link>
      </div>

      {!loading && recent.length === 0 ? (
        <EmptyState
          title="No complaints submitted yet"
          description="Help improve your neighborhood by submitting your first civic issue report with a photo and location."
          action={
            <Link to="/citizen/report" className="btn-primary">
              <FilePlus2 className="w-4 h-4" />
              Report Your First Issue
            </Link>
          }
        />
      ) : (
        <div className="card divide-y divide-[#E2E8F0]">
          {recent.map((inc) => (
            <Link
              key={inc.id}
              to={`/citizen/complaints/${inc.id}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                {inc.image_signed_url ? (
                  <img
                    src={inc.image_signed_url}
                    alt={inc.title}
                    className="w-12 h-12 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-slate-100 border border-[#E2E8F0] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#101828] truncate">{inc.title}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {CATEGORY_LABEL[inc.category] || inc.category} · {formatDate(inc.created_at)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <SeverityBadge severity={inc.severity} />
                <StatusBadge status={inc.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppLayout>
  )
}
