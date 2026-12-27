import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Percent,
  ShieldCheck,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import type { Incident } from '../types'
import { ErrorBanner, LoadingSpinner, StatCard } from '../components/Common'
import { IncidentMap } from '../components/IncidentMap'

interface PublicOverview {
  disclaimer: string
  stats: {
    total_complaints: number
    open_complaints: number
    resolved_complaints: number
    critical_issues: number
    overdue_sla: number
    resolution_rate: number
  }
  categories: Array<{ category: string; label: string; count: number }>
  departments: Array<{ department: string; count: number }>
  priorities: Array<{ priority: string; count: number }>
  map_points: Array<{
    id: string
    title: string
    category: string
    category_label: string
    severity: string | null
    status: string
    latitude: number
    longitude: number
    created_at: string
    is_demo_data: boolean
  }>
}

const PIE_COLORS: Record<string, string> = {
  critical: '#DC2626',
  high: '#F59E0B',
  medium: '#64748B',
  low: '#0F766E',
  unscored: '#172554',
}

export function PublicTransparencyPage() {
  const [data, setData] = useState<PublicOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<PublicOverview>('/public/overview')
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load public civic board.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  // Shape anonymized points for IncidentMap
  const mapIncidents: Incident[] = (data?.map_points || []).map((p) => ({
    id: p.id,
    citizen_id: null,
    title: p.title,
    description: '',
    category: p.category as Incident['category'],
    category_label: p.category_label,
    image_url: null,
    latitude: p.latitude,
    longitude: p.longitude,
    address: null,
    additional_info: null,
    severity: p.severity as Incident['severity'],
    status: p.status as Incident['status'],
    department_id: null,
    ai_summary: null,
    ai_confidence: null,
    ai_mode: null,
    is_demo_data: p.is_demo_data,
    created_at: p.created_at,
    updated_at: p.created_at,
  }))

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#101828]">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#101828] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-[#14B8A6]" />
            </div>
            <span className="font-bold text-base tracking-tight">CivicFix AI</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link to="/" className="btn-secondary hidden sm:inline-flex">Home</Link>
            <Link to="/citizen/report" className="btn-primary">Report an Issue</Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] uppercase tracking-wider">
              <Eye className="w-3.5 h-3.5" />
              Open Civic Accountability
            </span>
            <h1 className="text-3xl font-bold mt-1">Public Transparency Board</h1>
            <p className="text-sm text-[#64748B] mt-1 max-w-2xl">
              Live aggregate statistics and anonymized issue locations. Personal citizen identities,
              descriptions, photos, and internal logs are never exposed publicly.
            </p>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 text-xs text-amber-900">
          <strong>Prototype Notice:</strong> Statistics and map pins include clearly labelled simulated demonstration data. Not affiliated with any government authority.
        </div>

        {error && <ErrorBanner message={error} onRetry={load} />}

        {loading || !data ? (
          <LoadingSpinner label="Loading live civic board..." />
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              <StatCard label="Total Reports" value={data.stats.total_complaints} icon={FileText} accent="navy" />
              <StatCard label="Open Issues" value={data.stats.open_complaints} icon={Activity} accent="orange" />
              <StatCard label="Resolved" value={data.stats.resolved_complaints} icon={CheckCircle2} accent="teal" />
              <StatCard label="Critical" value={data.stats.critical_issues} icon={AlertTriangle} accent="red" />
              <StatCard label="Overdue SLA" value={data.stats.overdue_sla} icon={Clock} accent="red" hint="Prototype SLA" />
              <StatCard label="Resolution Rate" value={`${data.stats.resolution_rate}%`} icon={Percent} accent="teal" />
            </div>

            <div className="card p-5 space-y-3">
              <h2 className="text-base font-semibold">Anonymized City Issue Map ({mapIncidents.length} mapped)</h2>
              <IncidentMap incidents={mapIncidents} height="h-[440px]" linkPrefix="/citizen/complaints" />
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
              <div className="card p-5 lg:col-span-2">
                <h2 className="text-sm font-semibold mb-4">Reports by Category</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.categories} layout="vertical" margin={{ left: 20 }}>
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
                <h2 className="text-sm font-semibold mb-4">Priority Breakdown</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.priorities} dataKey="count" nameKey="priority" innerRadius={48} outerRadius={84} label>
                        {data.priorities.map((entry) => (
                          <Cell key={entry.priority} fill={PIE_COLORS[entry.priority] || '#64748B'} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
