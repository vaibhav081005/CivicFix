import { useState } from 'react'
import { CheckCircle2, Loader2, Shield, User } from 'lucide-react'
import { AppLayout } from '../layouts/AppLayout'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { api } from '../services/api'

export function ProfilePage({ portal }: { portal: 'citizen' | 'admin' }) {
  const { profile, health, refreshProfile } = useAuth()
  const toast = useToast()
  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [saving, setSaving] = useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fullName.trim()) {
      toast.error('Display name cannot be empty.')
      return
    }
    setSaving(true)
    try {
      await api.patch('/profile/me', { full_name: fullName.trim() })
      await refreshProfile()
      toast.success('Profile updated', 'Your display name has been saved.')
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppLayout portal={portal}>
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Account Settings</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Manage your CivicFix AI profile details and review your server-verified access role.
          </p>
        </div>

        <form onSubmit={handleSave} className="card p-6 space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-[#E2E8F0]">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#0F766E] to-[#14B8A6] text-white flex items-center justify-center font-bold text-lg">
              {(profile?.full_name || profile?.email || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div>
              <p className="text-base font-semibold text-[#101828]">{profile?.full_name || 'CivicFix User'}</p>
              <p className="text-xs text-[#64748B]">{profile?.email}</p>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="profileName">Full name</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="profileName"
                className="input pl-10"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="text-[#64748B]">Server-Verified Role</span>
              <p className="font-semibold text-[#101828] mt-1 flex items-center gap-1.5 capitalize">
                <Shield className="w-3.5 h-3.5 text-[#0F766E]" />
                {profile?.role || 'citizen'}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="text-[#64748B]">AI Investigation Mode</span>
              <p className="font-semibold text-[#101828] mt-1 flex items-center gap-1.5 capitalize">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E]" />
                {health?.effective_ai_mode || 'demo'}
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  )
}
