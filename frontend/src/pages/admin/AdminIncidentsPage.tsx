import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { Incident } from '../../types'
import { CATEGORIES, CATEGORY_LABEL, STATUS_OPTIONS, formatDate, shortId } from '../../utils/constants'
import { exportToCsv } from '../../utils/exportCsv'
import { SeverityBadge, SlaBadge, StatusBadge } from '../../components/Badges'
import { EmptyState, ErrorBanner, LoadingSpinner } from '../../components/Common'

const PAGE_SIZE = 15

export function AdminIncidentsPage() {
  const [items, setItems] = useState<Incident[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [severity, setSeverity] = useState('')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async (targetPage = page) => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(targetPage * PAGE_SIZE),
        sort_by: sortBy,
        sort_dir: sortDir,
      })
      if (status) qs.set('status', status)
      if (category) qs.set('category', category)
      if (severity) qs.set('severity', severity)
      if (search.trim()) qs.set('search', search.trim())
      const res = await api.get<{ items: Incident[]; total: number }>(`/incidents?${qs.toString()}`)
      setItems(res.items)
      setTotal(res.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incidents.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status, category, severity, sortBy, sortDir])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <AppLayout portal="admin">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Incident Management</h1>
          <p className="text-sm text-[#64748B] mt-0.5">{total} total complaint record(s)</p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              exportToCsv(
                'civicfix-incidents.csv',
                items.map((i) => ({
                  id: shortId(i.id),
                  title: i.title,
                  category: CATEGORY_LABEL[i.category] || i.category,
                  priority: i.severity || 'unscored',
                  status: i.status,
                  sla: i.sla?.label || '—',
                  department: i.department_name || 'Unassigned',
                  address: i.address || '',
                  created_at: i.created_at,
                })),
              )
            }
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4 mb-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setPage(0)
            load(0)
          }}
          className="relative lg:col-span-2"
        >
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="input pl-9"
            placeholder="Search title, description, address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </form>
        <select className="input" value={category} onChange={(e) => { setCategory(e.target.value); setPage(0) }}>
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select className="input" value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(0) }}>
          <option value="">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0) }}>
          {STATUS_OPTIONS.map((s) => <option key={s.value || 'all'} value={s.value}>{s.value ? s.label : 'All Statuses'}</option>)}
        </select>
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={() => load(page)} /></div>}

      {loading ? (
        <LoadingSpinner label="Loading incidents..." />
      ) : items.length === 0 ? (
        <EmptyState title="No incidents found" description="Adjust your search or filters to see complaints." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => { setSortBy('title'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc') }}>
                    Complaint Title
                  </th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Citizen</th>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => { setSortBy('severity'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc') }}>
                    Priority
                  </th>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => { setSortBy('status'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc') }}>
                    Status
                  </th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => { setSortBy('created_at'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc') }}>
                    Date
                  </th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {items.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-[#64748B]">{shortId(inc.id)}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#101828] max-w-xs truncate">{inc.title}</div>
                      {inc.address && <div className="text-xs text-[#64748B] truncate max-w-xs">{inc.address}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">
                      {CATEGORY_LABEL[inc.category] || inc.category}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">{inc.citizen_name}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><SeverityBadge severity={inc.severity} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={inc.status} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><SlaBadge sla={inc.sla} /></td>
                    <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">
                      {inc.department_name || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">
                      {formatDate(inc.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link to={`/admin/incidents/${inc.id}`} className="text-xs font-semibold text-[#0F766E] hover:underline">
                        Investigate →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
            <span>Page {page + 1} of {totalPages}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="btn-secondary text-xs py-1 px-2.5"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary text-xs py-1 px-2.5"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
