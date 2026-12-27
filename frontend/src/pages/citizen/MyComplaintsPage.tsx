import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FilePlus2, Search } from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { Incident } from '../../types'
import { CATEGORY_LABEL, STATUS_OPTIONS, formatDate } from '../../utils/constants'
import { SeverityBadge, StatusBadge } from '../../components/Badges'
import { EmptyState, ErrorBanner, LoadingSpinner } from '../../components/Common'

export function MyComplaintsPage() {
  const [items, setItems] = useState<Incident[]>([])
  const [total, setTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ limit: '50' })
      if (statusFilter) qs.set('status', statusFilter)
      if (search.trim()) qs.set('search', search.trim())
      const res = await api.get<{ items: Incident[]; total: number }>(`/incidents?${qs.toString()}`)
      setItems(res.items)
      setTotal(res.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load complaints.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter])

  return (
    <AppLayout portal="citizen">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">My Complaints</h1>
          <p className="text-sm text-[#64748B] mt-0.5">{total} complaint(s) found</p>
        </div>
        <Link to="/citizen/report" className="btn-primary">
          <FilePlus2 className="w-4 h-4" />
          Report Issue
        </Link>
      </div>

      {/* Filters */}
      <div className="card p-4 mb-5 space-y-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value || 'all'}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                statusFilter === opt.value
                  ? 'bg-[#101828] text-white border-[#101828]'
                  : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            load()
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="input pl-9"
              placeholder="Search title, description, or address..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-secondary">Search</button>
        </form>
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={load} /></div>}

      {loading ? (
        <LoadingSpinner label="Loading your complaints..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching complaints"
          description="Try clearing your filters or submit a new civic issue report."
          action={
            <Link to="/citizen/report" className="btn-primary">
              Report an Issue
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3">
          {items.map((inc) => (
            <Link
              key={inc.id}
              to={`/citizen/complaints/${inc.id}`}
              className="card p-4 flex flex-col sm:flex-row sm:items-center gap-4 hover:border-[#14B8A6] transition-colors"
            >
              {inc.image_signed_url ? (
                <img
                  src={inc.image_signed_url}
                  alt={inc.title}
                  className="w-20 h-16 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                />
              ) : (
                <div className="w-20 h-16 rounded-lg bg-slate-100 border border-[#E2E8F0] shrink-0 flex items-center justify-center text-[10px] text-[#64748B]">
                  No photo
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#101828] truncate">{inc.title}</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {CATEGORY_LABEL[inc.category] || inc.category}
                  {inc.address ? ` · ${inc.address}` : ''}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">{formatDate(inc.created_at)}</p>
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
