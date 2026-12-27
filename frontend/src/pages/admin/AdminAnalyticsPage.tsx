import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import { EmptyState, ErrorBanner, LoadingSpinner } from '../../components/Common'

interface DistData {
  categories: Array<{ category: string; label: string; count: number }>
  departments: Array<{ department: string; count: number }>
  priorities: Array<{ priority: string; count: number }>
  statuses: Array<{ status: string; count: number }>
  hotspots: Array<{ lat: number; lng: number; count: number }>
}

interface TrendPoint {
  date: string
  submitted: number
  resolved: number
}

const PIE_COLORS: Record<string, string> = {
  critical: '#DC2626',
  high: '#F59E0B',
  medium: '#64748B',
  low: '#0F766E',
  unscored: '#172554',
}

export function AdminAnalyticsPage() {
  const [dist, setDist] = useState<DistData | null>(null)
  const [trends, setTrends] = useState<TrendPoint[]>([])
  const [days, setDays] = useState(14)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [d, t] = await Promise.all([
        api.get<DistData>('/dashboard/category-distribution'),
        api.get<{ items: TrendPoint[] }>(`/dashboard/trends?days=${days}`),
      ])
      setDist(d)
      setTrends(t.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days])

  const hasData = dist && dist.categories.length > 0

  return (
    <AppLayout portal="admin">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Analytics &amp; Insights</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Computed directly from database records. Includes clearly labelled simulated demonstration data.
          </p>
        </div>
        <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={load} /></div>}

      {loading ? (
        <LoadingSpinner label="Computing analytics..." />
      ) : !hasData ? (
        <EmptyState
          title="Insufficient data for analytics"
          description="Charts will appear once civic complaints are stored in the database."
        />
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5 lg:col-span-2">
            <h2 className="text-sm font-semibold text-[#101828] mb-4">Daily Submission vs. Resolution Trend</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="submitted" stroke="#172554" strokeWidth={2} name="Submitted" />
                  <Line type="monotone" dataKey="resolved" stroke="#14B8A6" strokeWidth={2} name="Resolved" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-semibold text-[#101828] mb-4">Complaints by Category</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dist.categories} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="label" width={135} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0F766E" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-semibold text-[#101828] mb-4">Complaints by Priority</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dist.priorities}
                    dataKey="count"
                    nameKey="priority"
                    innerRadius={50}
                    outerRadius={90}
                    label
                  >
                    {dist.priorities.map((entry) => (
                      <Cell key={entry.priority} fill={PIE_COLORS[entry.priority] || '#64748B'} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-semibold text-[#101828] mb-4">Department Distribution (Simulated)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dist.departments}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="department" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#172554" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-semibold text-[#101828] mb-4">Geographic Hotspots (~1 km grid)</h2>
            {dist.hotspots.length === 0 ? (
              <p className="text-xs text-[#64748B] py-12 text-center">No coordinate-tagged complaints yet.</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] text-sm">
                {dist.hotspots.map((h) => (
                  <div key={`${h.lat}-${h.lng}`} className="py-2.5 flex items-center justify-between">
                    <span className="font-mono text-xs text-[#101828]">
                      {h.lat.toFixed(2)}, {h.lng.toFixed(2)}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0F766E] border border-teal-200">
                      {h.count} report(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  )
}
