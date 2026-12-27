import { useEffect, useState } from 'react'
import { Building2, Plus, Users, X, Loader2 } from 'lucide-react'
import { AppLayout } from '../../layouts/AppLayout'
import { api } from '../../services/api'
import type { Category, Department, Team } from '../../types'
import { CATEGORIES, CATEGORY_LABEL } from '../../utils/constants'
import { ErrorBanner, LoadingSpinner } from '../../components/Common'
import { useToast } from '../../contexts/ToastContext'

export function AdminDepartmentsPage() {
  const toast = useToast()
  const [items, setItems] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedCats, setSelectedCats] = useState<Category[]>(['road_damage'])

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<{ items: Department[] }>('/departments')
      setItems(res.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load departments.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const toggleCat = (cat: Category) => {
    setSelectedCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    )
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      toast.error('Department name must be at least 2 characters.')
      return
    }
    setBusy(true)
    try {
      await api.post('/departments', {
        name: name.trim(),
        description: description.trim() || null,
        supported_categories: selectedCats,
        is_active: true,
      })
      toast.success('Department created (simulated)')
      setShowAdd(false)
      setName('')
      setDescription('')
      setSelectedCats(['road_damage'])
      await load()
    } catch (err) {
      toast.error('Failed to create department', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppLayout portal="admin">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Departments (Simulated)</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Fictional municipal department definitions used for AI routing demonstrations.
          </p>
        </div>
        <button type="button" onClick={() => setShowAdd(true)} className="btn-primary">
          <Plus className="w-4 h-4" />
          Add Department
        </button>
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={load} /></div>}

      {loading ? (
        <LoadingSpinner label="Loading departments..." />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((d) => (
            <div key={d.id} className="card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-[#172554]">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-semibold text-[#101828]">{d.name}</h2>
                </div>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                  Demo
                </span>
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">{d.description || 'Simulated municipal department.'}</p>
              <div className="flex flex-wrap gap-1.5">
                {d.supported_categories.map((c) => (
                  <span key={c} className="text-[11px] px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#101828]">
                    {CATEGORY_LABEL[c] || c}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-[#101828]/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl border border-[#E2E8F0] shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#101828]">Add Simulated Department</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-[#64748B] hover:text-[#101828]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="label" htmlFor="deptName">Department name *</label>
              <input
                id="deptName"
                className="input"
                placeholder="e.g., Parks & Urban Forestry"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="deptDesc">Description</label>
              <textarea
                id="deptDesc"
                className="input min-h-[75px]"
                placeholder="Responsibilities handled by this simulated department..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Supported categories</label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => {
                  const active = selectedCats.includes(c.value)
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => toggleCat(c.value)}
                      className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                        active
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-slate-50'
                      }`}
                    >
                      {c.label}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={busy} className="btn-primary">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Create Department
              </button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  )
}

export function AdminTeamsPage() {
  const toast = useToast()
  const [items, setItems] = useState<Team[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [teamName, setTeamName] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [serviceArea, setServiceArea] = useState('')
  const [skillsText, setSkillsText] = useState('road_damage, inspection')
  const [radiusKm, setRadiusKm] = useState(8)
  const [description, setDescription] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [tRes, dRes] = await Promise.all([
        api.get<{ items: Team[] }>('/teams'),
        api.get<{ items: Department[] }>('/departments'),
      ])
      setItems(tRes.items)
      setDepartments(dRes.items)
      if (!departmentId && dRes.items[0]) setDepartmentId(dRes.items[0].id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teams.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const updateAvailability = async (teamId: string, availability: 'available' | 'busy' | 'offline') => {
    try {
      await api.patch(`/teams/${teamId}`, { availability })
      toast.success('Team availability updated')
      await load()
    } catch (err) {
      toast.error('Failed to update team', err instanceof Error ? err.message : undefined)
    }
  }

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentId || teamName.trim().length < 2) {
      toast.error('Please select a department and enter a team name.')
      return
    }
    setBusy(true)
    try {
      await api.post('/teams', {
        department_id: departmentId,
        team_name: teamName.trim(),
        service_area: serviceArea.trim() || null,
        skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        availability: 'available',
        service_radius_km: radiusKm,
        description: description.trim() || null,
      })
      toast.success('Demo team added')
      setShowAdd(false)
      setTeamName('')
      setServiceArea('')
      setDescription('')
      await load()
    } catch (err) {
      toast.error('Failed to add team', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppLayout portal="admin">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Field Teams (Demonstration Data)</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            All teams below are simulated records used by the AI agent for matching. No real municipal crew is connected.
          </p>
        </div>
        <button type="button" onClick={() => setShowAdd(true)} className="btn-primary">
          <Plus className="w-4 h-4" />
          Add Demo Team
        </button>
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={load} /></div>}

      {loading ? (
        <LoadingSpinner label="Loading teams..." />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {items.map((t) => (
            <div key={t.id} className="card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-teal-50 flex items-center justify-center text-[#0F766E]">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[#101828]">{t.team_name}</h2>
                    <p className="text-xs text-[#64748B]">{t.department_name}</p>
                  </div>
                </div>
                <select
                  className="input w-auto text-xs py-1 px-2"
                  value={t.availability}
                  onChange={(e) => updateAvailability(t.id, e.target.value as 'available' | 'busy' | 'offline')}
                >
                  <option value="available">Available</option>
                  <option value="busy">Busy</option>
                  <option value="offline">Offline</option>
                </select>
              </div>
              <p className="text-xs text-[#64748B]">{t.description || 'Simulated demonstration response team.'}</p>
              <div className="flex flex-wrap gap-3 text-xs text-[#64748B]">
                <span><strong className="text-[#101828]">Service area:</strong> {t.service_area || '—'}</span>
                <span><strong className="text-[#101828]">Radius:</strong> {t.service_radius_km} km</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {t.skills.map((s) => (
                  <span key={s} className="text-[11px] px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#101828]">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-[#101828]/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateTeam} className="bg-white rounded-xl border border-[#E2E8F0] shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#101828]">Add Demonstration Team</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-[#64748B] hover:text-[#101828]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="label" htmlFor="teamName">Team name *</label>
              <input id="teamName" className="input" placeholder="e.g., Rapid Repair Squad (Demo)" value={teamName} onChange={(e) => setTeamName(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="teamDept">Department *</label>
              <select id="teamDept" className="input" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} required>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="teamArea">Service area</label>
                <input id="teamArea" className="input" placeholder="City-wide" value={serviceArea} onChange={(e) => setServiceArea(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="teamRadius">Radius (km)</label>
                <input id="teamRadius" type="number" min={1} max={100} className="input" value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="teamSkills">Skills (comma-separated)</label>
              <input id="teamSkills" className="input" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="teamDesc">Description</label>
              <textarea id="teamDesc" className="input min-h-[65px]" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={busy} className="btn-primary">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Add Team
              </button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  )
}
