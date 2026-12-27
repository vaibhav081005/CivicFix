import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { Incident } from '../../types'
import { CATEGORIES, CATEGORY_LABEL, STATUS_OPTIONS } from '../../utils/constants'
import { IncidentMap } from '../../components/IncidentMap'
import { SeverityBadge, StatusBadge } from '../../components/Badges'
import { ErrorBanner, LoadingSpinner } from '../../components/Common'

export function AdminMapPage() {
  const [items, setItems] = useState<Incident[]>([])
  const [category, setCategory] = useState('')
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ limit: '200' })
      if (category) qs.set('category', category)
      if (severity) qs.set('severity', severity)
      if (status) qs.set('status', status)
      const res = await api.get<{ items: Incident[] }>(`/incidents?${qs.toString()}`)
      setItems(res.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load map data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, severity, status])

  const mapped = items.filter((i) => i.latitude !== null && i.longitude !== null)
  const unmapped = items.filter((i) => i.latitude === null || i.longitude === null)

  return (
    <AppLayout portal="admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#101828]">Interactive Civic Issue Map</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Showing {mapped.length} mapped incident(s) using exact database coordinates (OpenStreetMap).
        </p>
      </div>

      <div className="card p-4 mb-5 grid sm:grid-cols-3 gap-3">
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select className="input" value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_OPTIONS.map((s) => <option key={s.value || 'all'} value={s.value}>{s.value ? s.label : 'All Statuses'}</option>)}
        </select>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B] mb-3">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[#DC2626]" /> Critical</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[#F59E0B]" /> High</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[#64748B]" /> Medium</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[#0F766E]" /> Low</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[#172554]" /> Unscored</span>
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={load} /></div>}

      {loading ? (
        <LoadingSpinner label="Loading civic issue map..." />
      ) : (
        <div className="space-y-6">
          <IncidentMap incidents={mapped} height="h-[520px]" linkPrefix="/admin/incidents" />

          {unmapped.length > 0 && (
            <div className="card p-5">
              <h2 className="text-sm font-semibold text-[#101828] mb-3">
                Complaints Without Coordinates ({unmapped.length})
              </h2>
              <p className="text-xs text-[#64748B] mb-3">
                These reports have no verified latitude/longitude and are intentionally omitted from the map.
              </p>
              <div className="divide-y divide-[#E2E8F0]">
                {unmapped.map((inc) => (
                  <Link
                    key={inc.id}
                    to={`/admin/incidents/${inc.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50 px-2 -mx-2 rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#101828] truncate">{inc.title}</p>
                      <p className="text-xs text-[#64748B]">{CATEGORY_LABEL[inc.category] || inc.category}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={inc.severity} />
                      <StatusBadge status={inc.status} />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  )
}
