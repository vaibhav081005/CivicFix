import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from '../services/supabase'
import { api } from '../services/api'
import type { HealthInfo, Profile } from '../types'

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  health: HealthInfo | null
  loading: boolean
  isConfigured: boolean
  refreshProfile: () => Promise<Profile | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const loadHealth = useCallback(async () => {
    try {
      const h = await api.health()
      setHealth(h)
    } catch {
      setHealth(null)
    }
  }, [])

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!supabase) return null
    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      setProfile(null)
      return null
    }
    try {
      const p = await api.get<Profile>('/profile/me')
      setProfile(p)
      return p
    } catch {
      // Fallback: keep basic info from auth session until backend is reachable
      const fallback: Profile = {
        id: data.session.user.id,
        email: data.session.user.email ?? null,
        full_name: (data.session.user.user_metadata?.full_name as string) || null,
        role: 'citizen',
      }
      setProfile(fallback)
      return fallback
    }
  }, [])

  useEffect(() => {
    loadHealth()
    if (!supabase) {
      setLoading(false)
      return
    }

    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session) {
        await refreshProfile()
      }
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession)
      if (nextSession) {
        await refreshProfile()
      } else {
        setProfile(null)
      }
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadHealth, refreshProfile])

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        health,
        loading,
        isConfigured: isSupabaseConfigured,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
