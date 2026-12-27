import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react'
import { supabase } from '../services/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'

interface ShowcaseSlide {
  src: string
  category: string
  title: string
  meta: string
  accent: string
}

const SLIDES: ShowcaseSlide[] = [
  {
    src: '/images/civic-pothole.jpg',
    category: 'Road Damage / Pothole',
    title: 'Detect hazardous road damage before accidents happen.',
    meta: '300m duplicate scan · Deterministic severity scoring',
    accent: 'bg-amber-400/20 text-amber-200 border-amber-400/35',
  },
  {
    src: '/images/civic-streetlight.jpg',
    category: 'Broken Streetlight',
    title: 'Keep urban avenues and pedestrian lanes safely lit.',
    meta: 'Night-visibility safety flag · Electrical team routing',
    accent: 'bg-teal-400/20 text-teal-200 border-teal-400/35',
  },
  {
    src: '/images/civic-road-drain.jpg',
    category: 'Drainage & Waterlogging',
    title: 'Coordinate rapid response for blocked drains and waterlogging.',
    meta: 'Prototype SLA tracking · Verified completion evidence',
    accent: 'bg-sky-400/20 text-sky-200 border-sky-400/35',
  },
]

function friendlyAuthError(raw: string): string {
  const msg = raw.toLowerCase()
  if (msg.includes('invalid login credentials')) return 'Incorrect email or password. Please check and try again.'
  if (msg.includes('email not confirmed')) return 'Please verify your email address first using the link we sent you.'
  if (msg.includes('already registered') || msg.includes('already exists')) {
    return 'An account with this email already exists. Switch to Sign In instead.'
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (msg.includes('password') && msg.includes('short')) {
    return 'Password must be at least 6 characters long.'
  }
  return raw
}

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0
  if (pw.length >= 6) score += 1
  if (pw.length >= 10) score += 1
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-[#DC2626]' }
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-[#F59E0B]' }
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-[#0D9488]' }
  return { score: 4, label: 'Strong', color: 'bg-[#14B8A6]' }
}

export function AuthPage({ defaultMode = 'login' }: { defaultMode?: 'login' | 'register' }) {
  const [tab, setTab] = useState<'login' | 'register'>(
    defaultMode === 'register' ? 'register' : 'login',
  )

  const [slideIdx, setSlideIdx] = useState(0)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)

  const navigate = useNavigate()
  const { refreshProfile, isConfigured } = useAuth()
  const toast = useToast()

  useEffect(() => {
    const id = setInterval(() => {
      setSlideIdx((i) => (i + 1) % SLIDES.length)
    }, 5200)
    return () => clearInterval(id)
  }, [])

  const switchTab = (next: 'login' | 'register') => {
    setTab(next)
    setError(null)
    setInfoMsg(null)
  }

  const strength = getPasswordStrength(password)
  const slide = SLIDES[slideIdx]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfoMsg(null)

    if (!supabase) {
      setError('Supabase is not configured. Check frontend/.env.')
      return
    }
    const cleanEmail = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    if (tab === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name (at least 2 characters).')
        return
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.')
        return
      }
    }

    setBusy(true)
    try {
      if (tab === 'register') {
        const { data, error: err } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { full_name: fullName.trim() } },
        })
        if (err) throw err
        if (data.session) {
          await refreshProfile()
          toast.success('Account created', 'Welcome to CivicFix AI.')
          navigate('/citizen')
        } else {
          setInfoMsg(`Account created! Please check ${cleanEmail} for the verification link before signing in.`)
          toast.info('Verify your email', 'Check your inbox to activate your account.')
          setTab('login')
          setPassword('')
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        })
        if (err) throw err
        const p = await refreshProfile()
        toast.success('Welcome back', p?.full_name ? `Signed in as ${p.full_name}.` : 'Signed in successfully.')
        navigate(p?.role === 'admin' ? '/admin' : '/citizen')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.'
      setError(friendlyAuthError(msg))
    } finally {
      setBusy(false)
    }
  }

  const handlePasswordReset = async () => {
    setError(null)
    setInfoMsg(null)
    const cleanEmail = email.trim()
    if (!supabase || !cleanEmail) {
      setError('Enter your email address above first to receive a password reset link.')
      return
    }
    setBusy(true)
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(cleanEmail)
      if (err) throw err
      setInfoMsg(`Password reset instructions have been sent to ${cleanEmail}.`)
      toast.info('Reset email sent', 'Check your inbox.')
    } catch (err: unknown) {
      setError(friendlyAuthError(err instanceof Error ? err.message : 'Could not send reset email.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex flex-col">
      <header className="bg-white/85 backdrop-blur-md border-b border-[#E2E8F0] h-16 px-6 flex items-center justify-between sticky top-0 z-30">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#101828] to-[#172554] flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-5 h-5 text-[#14B8A6]" />
          </div>
          <span className="font-bold text-base tracking-tight text-[#101828]">CivicFix AI</span>
        </Link>
        <div className="flex items-center gap-4 text-sm">
          <Link to="/transparency" className="text-[#64748B] hover:text-[#101828] hidden sm:inline">
            Public Board
          </Link>
          <Link to="/" className="text-[#64748B] hover:text-[#101828]">
            ← Back to Home
          </Link>
        </div>
      </header>

      <div className="flex-1 grid lg:grid-cols-12">
        {/* Left Real-Photo Showcase Carousel */}
        <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#0B1220] text-white flex-col justify-between p-10">
          <AnimatePresence mode="wait">
            <motion.img
              key={slide.src}
              src={slide.src}
              alt={slide.category}
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 w-full h-full object-cover"
            />
          </AnimatePresence>

          {/* Dark cinematic readability scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/55 to-[#0B1220]/65"
          />

          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-medium text-teal-200">
              <span className="w-2 h-2 rounded-full bg-[#14B8A6] animate-pulse" />
              CivicFix AI · Live Triage Prototype
            </span>
            <span className="text-[11px] text-slate-300 bg-black/35 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
              Illustrative Issue Photography
            </span>
          </div>

          <div className="relative z-10 max-w-lg space-y-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide.title}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.45 }}
                className="space-y-3"
              >
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border backdrop-blur-md ${slide.accent}`}>
                  {slide.category}
                </span>
                <h2 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight">
                  {slide.title}
                </h2>
                <p className="text-sm text-slate-200/90">{slide.meta}</p>
              </motion.div>
            </AnimatePresence>

            {/* Slide selector dots */}
            <div className="flex items-center gap-2 pt-2">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.src}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Show ${s.category}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === slideIdx ? 'w-8 bg-[#14B8A6]' : 'w-2.5 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right Authentication Form */}
        <div className="lg:col-span-6 flex items-center justify-center p-5 sm:p-10">
          <div className="card p-7 sm:p-9 max-w-md w-full">
            {/* Mobile compact image banner */}
            <div className="lg:hidden relative h-32 rounded-xl overflow-hidden mb-5 border border-[#E2E8F0]">
              <img src={slide.src} alt={slide.category} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/90 via-[#0B1220]/30 to-transparent flex items-end p-3">
                <span className="text-xs font-semibold text-white">{slide.category}</span>
              </div>
            </div>

            {/* Segmented Mode Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-[#E2E8F0] mb-6">
              {([
                { id: 'login', label: 'Sign In' },
                { id: 'register', label: 'Sign Up' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                    tab === item.id
                      ? 'bg-white text-[#101828] shadow-sm border border-[#E2E8F0]/80'
                      : 'text-[#64748B] hover:text-[#101828]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mb-5">
              <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
                {tab === 'register' ? 'Create your account' : 'Welcome back'}
              </h1>
              <p className="text-xs text-[#64748B] mt-1">
                {tab === 'register'
                  ? 'Public registration creates a verified citizen account.'
                  : 'Sign in once — CivicFix automatically opens your authorized portal.'}
              </p>
            </div>

            {!isConfigured && (
              <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Supabase env vars are missing in <code>frontend/.env</code>.
              </div>
            )}

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {infoMsg && (
              <div className="mb-4 p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-[#0F766E] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === 'register' && (
                <div>
                  <label className="label" htmlFor="fullName">Full name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="fullName"
                      type="text"
                      className="input pl-10"
                      placeholder="Your full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="label" htmlFor="email">Email address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email"
                    type="email"
                    className="input pl-10"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="label" htmlFor="password">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="input pl-10 pr-11"
                    placeholder="At least 6 characters"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#101828]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {tab === 'register' && password.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className={`h-1 rounded-full transition-colors ${
                            n <= strength.score ? strength.color : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      Strength: <strong className="text-[#101828]">{strength.label}</strong>
                    </p>
                  </div>
                )}
              </div>

              <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {tab === 'register' ? 'Create Account' : 'Sign In'}
              </button>
            </form>

            {tab !== 'register' && (
              <div className="mt-3 text-right">
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="text-xs font-medium text-[#0F766E] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <p className="mt-6 pt-5 border-t border-[#E2E8F0] text-[11px] text-[#64748B] text-center leading-relaxed">
              Protected by Supabase Auth with server-side JWT &amp; role verification.
              Hackathon prototype — not affiliated with any government authority.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
