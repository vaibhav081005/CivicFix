import React, { useEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue, useScroll, useSpring, useTransform } from 'framer-motion'
import { Activity, Bot, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react'

/**
 * Interactive GPU-accelerated 3D perspective tilt card with specular light sheen.
 */
export function TiltCard3D({
  children,
  className = '',
  intensity = 7,
}: {
  children: React.ReactNode
  className?: string
  intensity?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)

  const rotateX = useSpring(useTransform(my, [0, 1], [intensity, -intensity]), { stiffness: 260, damping: 24 })
  const rotateY = useSpring(useTransform(mx, [0, 1], [-intensity, intensity]), { stiffness: 260, damping: 24 })
  const glareX = useTransform(mx, [0, 1], ['0%', '100%'])
  const glareY = useTransform(my, [0, 1], ['0%', '100%'])

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    mx.set((e.clientX - rect.left) / rect.width)
    my.set((e.clientY - rect.top) / rect.height)
  }

  const handleLeave = () => {
    mx.set(0.5)
    my.set(0.5)
  }

  return (
    <div style={{ perspective: '1000px' }} className="h-full">
      <motion.div
        ref={ref}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        whileHover={{ scale: 1.015 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className={`relative h-full will-change-transform group ${className}`}
      >
        {children}
        {/* Subtle specular highlight tracking cursor */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          style={{
            background: useTransform(
              [glareX, glareY],
              ([x, y]) =>
                `radial-gradient(280px circle at ${x} ${y}, rgba(20, 184, 166, 0.14), transparent 65%)`,
            ),
          }}
        />
      </motion.div>
    </div>
  )
}

/**
 * Scroll-triggered 3D rise & tilt entrance.
 */
export function Reveal3D({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode
  delay?: number
  className?: string
}) {
  return (
    <div style={{ perspective: '1000px' }} className={className}>
      <motion.div
        initial={{ opacity: 0, y: 26, rotateX: 10, scale: 0.98 }}
        whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.18 }}
        transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {children}
      </motion.div>
    </div>
  )
}

/**
 * Photorealistic 3D layered smart-city showcase stage for the hero.
 * Cycles through all 6 real civic issue photos with mouse-reactive 3D tilt,
 * depth-layered flanking cards, an animated AI scan line, and floating HUD chips.
 */
const HERO_PHOTOS = [
  { src: '/images/civic-pothole.jpg', label: 'Road Damage / Pothole', severity: 'HIGH', color: 'text-amber-300 bg-amber-500/20 border-amber-400/40' },
  { src: '/images/civic-streetlight.jpg', label: 'Broken Streetlight', severity: 'HIGH', color: 'text-amber-300 bg-amber-500/20 border-amber-400/40' },
  { src: '/images/civic-road-drain.jpg', label: 'Blocked Drainage', severity: 'CRITICAL', color: 'text-red-300 bg-red-500/20 border-red-400/40' },
  { src: '/images/civic-water-leak.jpg', label: 'Water Leakage', severity: 'MEDIUM', color: 'text-teal-200 bg-teal-500/20 border-teal-400/40' },
  { src: '/images/civic-garbage.jpg', label: 'Garbage Overflow', severity: 'MEDIUM', color: 'text-teal-200 bg-teal-500/20 border-teal-400/40' },
  { src: '/images/civic-pedestrian.jpg', label: 'Pedestrian Safety', severity: 'HIGH', color: 'text-amber-300 bg-amber-500/20 border-amber-400/40' },
]

export function SmartCityHero3D() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const px = useMotionValue(0)
  const py = useMotionValue(0)

  const rotX = useSpring(useTransform(py, [-0.5, 0.5], [10, -10]), { stiffness: 150, damping: 22 })
  const rotY = useSpring(useTransform(px, [-0.5, 0.5], [-12, 12]), { stiffness: 150, damping: 22 })

  useEffect(() => {
    const id = setInterval(() => setActive((i) => (i + 1) % HERO_PHOTOS.length), 3800)
    return () => clearInterval(id)
  }, [])

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    px.set((e.clientX - r.left) / r.width - 0.5)
    py.set((e.clientY - r.top) / r.height - 0.5)
  }

  const handleLeave = () => {
    px.set(0)
    py.set(0)
  }

  const current = HERO_PHOTOS[active]
  const prev = HERO_PHOTOS[(active + HERO_PHOTOS.length - 1) % HERO_PHOTOS.length]
  const next = HERO_PHOTOS[(active + 1) % HERO_PHOTOS.length]

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className="relative h-[390px] sm:h-[440px] w-full flex items-center justify-center select-none"
      style={{ perspective: '1200px' }}
    >
      {/* Ambient glow */}
      <div
        aria-hidden="true"
        className="absolute w-80 h-80 rounded-full bg-[#14B8A6]/25 blur-3xl animate-pulse-slow"
      />

      {/* 3D Interactive Photo Deck */}
      <motion.div
        style={{ rotateX: rotX, rotateY: rotY, transformStyle: 'preserve-3d' }}
        className="relative w-full max-w-[460px] h-[300px] sm:h-[320px] flex items-center justify-center"
      >
        {/* Left flanking depth card */}
        <motion.div
          key={`left-${prev.src}`}
          initial={{ opacity: 0.4, scale: 0.86 }}
          animate={{ opacity: 0.72, scale: 0.9 }}
          transition={{ duration: 0.6 }}
          style={{ transform: 'translateX(-115px) translateY(18px) translateZ(-60px) rotateY(18deg) rotateZ(-5deg)' }}
          className="hidden sm:block absolute w-52 h-36 rounded-2xl overflow-hidden border border-white/20 shadow-2xl"
        >
          <img src={prev.src} alt={prev.label} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-[#0B1220]/35" />
        </motion.div>

        {/* Right flanking depth card */}
        <motion.div
          key={`right-${next.src}`}
          initial={{ opacity: 0.4, scale: 0.86 }}
          animate={{ opacity: 0.72, scale: 0.9 }}
          transition={{ duration: 0.6 }}
          style={{ transform: 'translateX(115px) translateY(-16px) translateZ(-60px) rotateY(-18deg) rotateZ(5deg)' }}
          className="hidden sm:block absolute w-52 h-36 rounded-2xl overflow-hidden border border-white/20 shadow-2xl"
        >
          <img src={next.src} alt={next.label} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-[#0B1220]/35" />
        </motion.div>

        {/* Center primary real-photo card with AI scan beam */}
        <motion.div
          key={current.src}
          initial={{ opacity: 0.5, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          style={{ transform: 'translateZ(40px)' }}
          className="relative w-[300px] sm:w-[340px] h-[225px] sm:h-[245px] rounded-2xl overflow-hidden border border-[#14B8A6]/60 shadow-[0_28px_70px_rgba(0,0,0,0.65),0_0_32px_rgba(20,184,166,0.22)] bg-[#0B1220]"
        >
          <img src={current.src} alt={current.label} className="w-full h-full object-cover" />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/90 via-transparent to-[#0B1220]/35"
          />

          {/* Sweeping AI scan line */}
          <motion.div
            aria-hidden="true"
            animate={{ top: ['0%', '100%', '0%'] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent shadow-[0_0_14px_#14B8A6]"
          />

          {/* Top overlay tag */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-teal-200">
              <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6] animate-pulse" />
              AI Vision Scan
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border backdrop-blur-md ${current.color}`}>
              {current.severity}
            </span>
          </div>

          {/* Bottom caption */}
          <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-white leading-tight">{current.label}</p>
              <p className="text-[10px] text-slate-300 mt-0.5">Click-to-report · Illustrative preview</p>
            </div>
            <div className="flex gap-1">
              {HERO_PHOTOS.map((p, idx) => (
                <button
                  key={p.src}
                  type="button"
                  onClick={() => setActive(idx)}
                  aria-label={`Preview ${p.label}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === active ? 'w-4 bg-[#14B8A6]' : 'w-1.5 bg-white/40'
                  }`}
                />
              ))}
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Floating HUD chips */}
      <motion.div
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        className="hidden sm:flex items-center gap-2.5 absolute top-5 left-2 bg-[#101828]/85 backdrop-blur-md border border-[#14B8A6]/40 rounded-xl px-3.5 py-2.5 shadow-2xl"
      >
        <div className="w-8 h-8 rounded-lg bg-[#14B8A6]/20 flex items-center justify-center text-[#14B8A6]">
          <Bot className="w-4 h-4" />
        </div>
        <div className="text-left">
          <p className="text-[11px] font-semibold text-white">AI Agent Pipeline</p>
          <p className="text-[10px] text-teal-300">9 allowlisted tools active</p>
        </div>
      </motion.div>

      <motion.div
        animate={{ y: [0, 6, 0] }}
        transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
        className="hidden sm:flex items-center gap-2.5 absolute bottom-6 right-1 bg-[#101828]/85 backdrop-blur-md border border-white/20 rounded-xl px-3.5 py-2.5 shadow-2xl"
      >
        <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400">
          <CheckCircle2 className="w-4 h-4" />
        </div>
        <div className="text-left">
          <p className="text-[11px] font-semibold text-white">Human-in-the-Loop</p>
          <p className="text-[10px] text-slate-300">Admin approval enforced</p>
        </div>
      </motion.div>

      <motion.div
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        className="hidden sm:flex items-center gap-2 absolute bottom-4 left-4 bg-[#0b1220]/85 backdrop-blur-md border border-amber-400/35 rounded-full px-3 py-1.5 shadow-xl text-[10px] text-amber-200 font-medium"
      >
        <MapPin className="w-3 h-3 text-amber-400" />
        300m Duplicate Radius Scan
      </motion.div>

      <motion.div
        animate={{ y: [0, 4, 0] }}
        transition={{ duration: 3.9, repeat: Infinity, ease: 'easeInOut' }}
        className="hidden sm:flex items-center gap-1.5 absolute top-8 right-3 bg-[#0b1220]/85 backdrop-blur-md border border-teal-400/35 rounded-full px-3 py-1.5 shadow-xl text-[10px] text-teal-200 font-medium"
      >
        <Activity className="w-3 h-3 text-[#14B8A6]" />
        Live SLA Tracking
      </motion.div>

      <span className="sr-only">
        <ShieldCheck className="w-3 h-3" />
        Interactive 3D smart city issue photo showcase
      </span>
    </div>
  )
}

/**
 * Razor-thin spring-smoothed reading/scroll progress rail at the top of the viewport.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 })
  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className="fixed top-0 left-0 right-0 h-[3px] z-[60] bg-gradient-to-r from-[#0F766E] via-[#14B8A6] to-[#38BDF8] pointer-events-none"
    />
  )
}

/**
 * Tactile magnetic wrapper for primary hero CTAs.
 */
export function MagneticButton({
  children,
  className = '',
  strength = 0.22,
}: {
  children: React.ReactNode
  className?: string
  strength?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 260, damping: 18 })
  const sy = useSpring(y, { stiffness: 260, damping: 18 })

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    x.set((e.clientX - (r.left + r.width / 2)) * strength)
    y.set((e.clientY - (r.top + r.height / 2)) * strength)
  }

  const handleLeave = () => {
    x.set(0)
    y.set(0)
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ x: sx, y: sy }}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  )
}

/**
 * Smoothly animates integer/float KPI counters from 0 to their live database value.
 */
export function AnimatedNumber({ value }: { value: string | number }) {
  const isPureNumber = typeof value === 'number'
  const [display, setDisplay] = useState<string>(isPureNumber ? '0' : String(value))

  useEffect(() => {
    if (!isPureNumber) {
      setDisplay(String(value))
      return
    }
    const controls = animate(0, value, {
      duration: 0.75,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(String(Math.round(latest))),
    })
    return () => controls.stop()
  }, [value, isPureNumber])

  return <>{display}</>
}

/**
 * Seamless horizontal architecture marquee bar.
 */
export function MarqueeStrip({ items }: { items: string[] }) {
  const doubled = [...items, ...items]
  return (
    <div className="bg-[#0B1220] border-b border-[#172554] py-3 overflow-hidden select-none">
      <motion.div
        className="flex items-center gap-8 whitespace-nowrap w-max"
        animate={{ x: ['0%', '-50%'] }}
        transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
      >
        {doubled.map((item, idx) => (
          <span key={`${item}-${idx}`} className="inline-flex items-center gap-3 text-xs font-medium text-slate-300 tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6]" />
            {item}
          </span>
        ))}
      </motion.div>
    </div>
  )
}
