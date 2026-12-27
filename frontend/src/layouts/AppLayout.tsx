import React, { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Bell,
  Building2,
  ClipboardCheck,
  FilePlus2,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Map,
  Menu,
  ShieldCheck,
  Sparkles,
  BarChart3,
  X,
  Info,
  Settings,
  Users,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import type { AppNotification } from '../types'
import { formatDate } from '../utils/constants'
import { ModeBadge } from '../components/Badges'

const citizenLinks = [
  { to: '/citizen', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/citizen/report', label: 'Report Issue', icon: FilePlus2 },
  { to: '/citizen/complaints', label: 'My Complaints', icon: ListChecks },
  { to: '/citizen/profile', label: 'Account Settings', icon: Settings },
]

const adminLinks = [
  { to: '/admin', label: 'Command Center', icon: LayoutDashboard, end: true },
  { to: '/admin/incidents', label: 'Incidents', icon: ListChecks },
  { to: '/admin/work-orders', label: 'Work Orders', icon: ClipboardCheck },
  { to: '/admin/map', label: 'Issue Map', icon: Map },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/departments', label: 'Departments', icon: Building2 },
  { to: '/admin/teams', label: 'Teams', icon: Users },
  { to: '/admin/profile', label: 'Account Settings', icon: Settings },
]

export function AppLayout({
  portal,
  children,
}: {
  portal: 'citizen' | 'admin'
  children: React.ReactNode
}) {
  const { profile, health, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  const links = portal === 'admin' ? adminLinks : citizenLinks

  const loadNotifications = async () => {
    try {
      const res = await api.get<{ items: AppNotification[]; unread_count: number }>('/notifications?limit=12')
      setNotifications(res.items)
      setUnreadCount(res.unread_count)
    } catch {
      // silent
    }
  }

  useEffect(() => {
    loadNotifications()
    const timer = setInterval(loadNotifications, 30000)
    return () => clearInterval(timer)
  }, [])

  const markRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`)
      loadNotifications()
    } catch {
      // ignore
    }
  }

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all')
      loadNotifications()
    } catch {
      // ignore
    }
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/')
  }

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <Link to="/" className="flex items-center gap-2.5 text-white">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#14B8A6] to-[#0F766E] flex items-center justify-center shadow-[0_0_16px_rgba(20,184,166,0.35)]">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold leading-none tracking-tight">CivicFix AI</p>
            <p className="text-[10px] text-teal-300/80 mt-0.5 uppercase tracking-widest font-medium">
              {portal === 'admin' ? 'Command Center' : 'Citizen Portal'}
            </p>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden text-slate-400 hover:text-white"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {links.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-[#14B8A6]/20 to-transparent text-[#2DD4BF] shadow-[inset_2px_0_0_#14B8A6]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {item.label}
            </NavLink>
          )
        })}

        {profile?.role === 'admin' && (
          <div className="pt-4 mt-4 border-t border-white/10">
            <Link
              to={portal === 'admin' ? '/citizen' : '/admin'}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Switch to {portal === 'admin' ? 'Citizen Portal' : 'Admin Portal'}
            </Link>
          </div>
        )}
      </nav>

      <div className="p-4 border-t border-white/10">
        <div className="mb-3">
          <p className="text-xs font-medium text-white truncate">{profile?.full_name || 'Account'}</p>
          <p className="text-[11px] text-slate-400 truncate">{profile?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 bg-white/5 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-gradient-to-b from-[#0B1220] via-[#101828] to-[#0E172A] border-r border-white/5 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#101828]/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 bg-[#101828] h-full z-10">{navContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/80 backdrop-blur-md border-b border-[#E2E8F0]/80 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#64748B]">
              <Info className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Hackathon prototype — simulated municipal departments &amp; teams</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {health && <ModeBadge mode={health.effective_ai_mode} />}

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v)
                  if (!notifOpen) loadNotifications()
                }}
                className="relative p-2 rounded-lg text-[#64748B] hover:bg-slate-100 hover:text-[#101828]"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-20 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#101828]">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-xs font-medium text-[#0F766E] hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-xs text-[#64748B] text-center">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            onClick={() => {
                              if (!n.is_read) markRead(n.id)
                              if (n.incident_id) {
                                setNotifOpen(false)
                                navigate(
                                  portal === 'admin'
                                    ? `/admin/incidents/${n.incident_id}`
                                    : `/citizen/complaints/${n.incident_id}`,
                                )
                              }
                            }}
                            className={`p-3.5 cursor-pointer hover:bg-slate-50 ${
                              !n.is_read ? 'bg-teal-50/40' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#101828]">{n.title}</p>
                              {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#14B8A6] shrink-0 mt-1" />}
                            </div>
                            <p className="text-xs text-[#64748B] mt-0.5">{n.message}</p>
                            <p className="text-[10px] text-slate-400 mt-1">{formatDate(n.created_at)}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {health?.config_warnings && health.config_warnings.length > 0 && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-6 py-2 text-xs text-amber-900">
            <strong>Configuration notice:</strong> {health.config_warnings.join(' ')}
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  )
}
