import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Construction,
  Droplets,
  Eye,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Trash2,
  Users,
  AlertTriangle,
  Footprints,
  GitMerge,
  Gauge,
} from 'lucide-react'
import {
  MagneticButton,
  MarqueeStrip,
  Reveal3D,
  ScrollProgressBar,
  SmartCityHero3D,
  TiltCard3D,
} from '../components/Motion3D'

const issues = [
  {
    label: 'Road Damage & Potholes',
    desc: 'Deep asphalt craters, broken road surfaces and traffic hazards.',
    dept: 'Road Maintenance',
    image: '/images/civic-pothole.jpg',
    icon: Construction,
  },
  {
    label: 'Garbage Overflow',
    desc: 'Overflowing community bins, illegal dumping and sanitation risks.',
    dept: 'Solid Waste Management',
    image: '/images/civic-garbage.jpg',
    icon: Trash2,
  },
  {
    label: 'Water Leakage',
    desc: 'Burst pipelines, continuous leaks and clean water wastage.',
    dept: 'Water Supply',
    image: '/images/civic-water-leak.jpg',
    icon: Droplets,
  },
  {
    label: 'Blocked Drainage',
    desc: 'Clogged storm-water drains, silt buildup and street waterlogging.',
    dept: 'Drainage Management',
    image: '/images/civic-road-drain.jpg',
    icon: AlertTriangle,
  },
  {
    label: 'Broken Streetlights',
    desc: 'Unlit lamp posts, dark pedestrian lanes and night-safety issues.',
    dept: 'Electrical Maintenance',
    image: '/images/civic-streetlight.jpg',
    icon: Lightbulb,
  },
  {
    label: 'Pedestrian Safety',
    desc: 'Cracked footpaths, tilted slabs and unsafe walking corridors.',
    dept: 'Public Infrastructure',
    image: '/images/civic-pedestrian.jpg',
    icon: Footprints,
  },
]

const workflow = [
  { step: '01', title: 'Citizen Submits Report', desc: 'Upload a photo, pin the location on OpenStreetMap, and describe the issue.' },
  { step: '02', title: 'AI Agent Investigates', desc: 'Multi-step backend tools analyze the complaint, check nearby duplicates, and score severity.' },
  { step: '03', title: 'Work Order Proposed', desc: 'The agent identifies a simulated department and available demo team, queuing a work order.' },
  { step: '04', title: 'Human Approval & Tracking', desc: 'Administrators approve, assign, update progress, and upload resolution evidence.' },
]

const capabilities = [
  {
    icon: Bot,
    title: 'Multi-Step Tool Execution',
    desc: 'Allowlisted Python tools driven by Gemini function calling (with clearly labelled demo fallback).',
  },
  {
    icon: GitMerge,
    title: 'Explainable Duplicate Detection',
    desc: 'Combines Haversine distance, category match, time window, and text similarity without auto-merging.',
  },
  {
    icon: Gauge,
    title: 'Transparent Severity Scoring',
    desc: 'Deterministic rule-based priority recommendations with documented weights and safety hazard floors.',
  },
  {
    icon: ShieldCheck,
    title: 'Human-in-the-Loop Governance',
    desc: 'AI can never approve its own work orders. Every operational action requires administrator authorization.',
  },
]

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#101828]">
      <ScrollProgressBar />
      {/* Navbar */}
      <header className="bg-white/85 backdrop-blur-md border-b border-[#E2E8F0]/80 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#101828] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-[#14B8A6]" />
            </div>
            <span className="font-bold text-base tracking-tight text-[#101828]">CivicFix AI</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-[#64748B]">
            <a href="#how-it-works" className="hover:text-[#101828]">How It Works</a>
            <a href="#capabilities" className="hover:text-[#101828]">AI Capabilities</a>
            <Link to="/transparency" className="hover:text-[#101828]">Public Board</Link>
            <a href="#transparency" className="hover:text-[#101828]">Transparency</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link to="/login" className="btn-secondary hidden sm:inline-flex">
              Sign In
            </Link>
            <Link to="/register" className="btn-primary">
              Report an Issue
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-[#0B1220] text-white border-b border-[#172554] relative overflow-hidden">
        {/* Subtle real-photo atmospheric backdrop */}
        <img
          src="/images/civic-streetlight.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.18] mix-blend-luminosity scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0B1220]/95 via-[#101828]/88 to-[#172554]/85"
        />
        {/* Drifting ambient aurora depth orbs */}
        <motion.div
          aria-hidden="true"
          animate={{ x: [0, 30, 0], y: [0, -20, 0], scale: [1, 1.08, 1] }}
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#14B8A6]/15 blur-[90px]"
        />
        <motion.div
          aria-hidden="true"
          animate={{ x: [0, -28, 0], y: [0, 24, 0], scale: [1, 1.12, 1] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -bottom-28 right-10 w-[440px] h-[440px] rounded-full bg-[#1E3A8A]/35 blur-[100px]"
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 lg:py-24 grid lg:grid-cols-12 gap-10 items-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#14B8A6] text-xs font-medium mb-5 border border-[#14B8A6]/30">
              <Bot className="w-3.5 h-3.5" />
              AI-Powered Civic Operations Platform (Hackathon Prototype)
            </span>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              Smarter Cities Begin With Faster Civic Action.
            </h1>
            <p className="text-lg text-slate-300 mt-5 max-w-2xl leading-relaxed">
              CivicFix AI transforms citizen reports into intelligent, prioritized and trackable civic action plans.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <MagneticButton>
                <Link
                  to="/citizen/report"
                  className="inline-flex items-center gap-2 bg-[#14B8A6] hover:bg-[#0D9488] text-[#101828] font-semibold px-5 py-3 rounded-lg text-sm transition-all hover:shadow-[0_0_28px_rgba(20,184,166,0.5)]"
                >
                  Report an Issue
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </MagneticButton>
              <Link
                to="/transparency"
                className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 text-white font-medium px-5 py-3 rounded-lg text-sm border border-white/15 backdrop-blur-sm transition-colors"
              >
                Public Transparency Board
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 text-slate-300 hover:text-white font-medium px-4 py-3 text-sm"
              >
                Sign In
              </Link>
            </div>
          </motion.div>

          <div className="lg:col-span-6">
            <SmartCityHero3D />
          </div>
        </div>
      </section>

      <MarqueeStrip
        items={[
          '9 Allowlisted AI Agent Tools',
          '300m Haversine Duplicate Detection',
          'Transparent Rule-Based Severity Engine',
          'Human-in-the-Loop Work-Order Approvals',
          'Voice-to-Text Citizen Reporting',
          'Live SLA Overdue Tracking',
          'PostgreSQL Row Level Security',
          'Open Civic Transparency Board',
        ]}
      />

      {/* Supported issues */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <Reveal3D className="max-w-2xl mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200/70 text-[11px] font-semibold text-[#0F766E] uppercase tracking-wider">
            Civic Issues Supported
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mt-3 text-[#0F172A]">
            Structured triage across urban infrastructure
          </h2>
        </Reveal3D>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {issues.map(({ label, desc, dept, image, icon: Icon }, i) => (
            <Reveal3D key={label} delay={i * 0.06}>
              <TiltCard3D intensity={7}>
                <Link
                  to="/citizen/report"
                  className="group relative block h-72 rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-[0_10px_30px_-14px_rgba(15,23,42,0.35)] hover:shadow-[0_20px_44px_-14px_rgba(15,118,110,0.4)] hover:border-[#14B8A6]/60 transition-all duration-300"
                >
                  <img
                    src={image}
                    alt={label}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/45 to-transparent"
                  />
                  <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                    <span className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-[#2DD4BF]">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-slate-200">
                      {dept}
                    </span>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
                    <h3 className="text-lg font-bold tracking-tight leading-snug">{label}</h3>
                    <p className="text-xs text-slate-200/85 mt-1 leading-relaxed">{desc}</p>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2DD4BF] mt-3 transition-transform duration-300 group-hover:translate-x-1">
                      Report this issue
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              </TiltCard3D>
            </Reveal3D>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section id="how-it-works" className="bg-white/80 backdrop-blur-sm border-y border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <Reveal3D className="max-w-2xl mb-12">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-[#E2E8F0] text-[11px] font-semibold text-[#172554] uppercase tracking-wider">
              How CivicFix AI Works
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mt-3 text-[#0F172A]">
              From citizen report to verified resolution
            </h2>
          </Reveal3D>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {workflow.map((item, i) => (
              <Reveal3D key={item.step} delay={i * 0.08}>
                <TiltCard3D intensity={7}>
                  <div className="card p-6 h-full bg-[#F8FAFC] hover:shadow-md hover:border-[#14B8A6]/50 transition-shadow">
                    <span className="text-xs font-mono font-bold text-[#0F766E]">STEP {item.step}</span>
                    <h3 className="text-base font-semibold mt-2 text-[#101828]">{item.title}</h3>
                    <p className="text-sm text-[#64748B] mt-2 leading-relaxed">{item.desc}</p>
                  </div>
                </TiltCard3D>
              </Reveal3D>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <Reveal3D className="max-w-2xl mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200/70 text-[11px] font-semibold text-[#0F766E] uppercase tracking-wider">
            AI-Powered Capabilities
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mt-3 text-[#0F172A]">
            Auditable agent engineering, not a black-box chatbot
          </h2>
        </Reveal3D>
        <div className="grid md:grid-cols-2 gap-6">
          {capabilities.map(({ icon: Icon, title, desc }, i) => (
            <Reveal3D key={title} delay={i * 0.08}>
              <TiltCard3D intensity={6}>
                <div className="card p-6 h-full flex items-start gap-4 hover:shadow-md hover:border-[#14B8A6]/50 transition-shadow">
                  <div className="w-10 h-10 rounded-lg bg-teal-50 text-[#0F766E] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#101828]">{title}</h3>
                    <p className="text-sm text-[#64748B] mt-1 leading-relaxed">{desc}</p>
                  </div>
                </div>
              </TiltCard3D>
            </Reveal3D>
          ))}
        </div>
      </section>

      {/* Benefits */}
      <section className="bg-white border-y border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid md:grid-cols-2 gap-8">
          <div className="card p-6">
            <div className="flex items-center gap-2 text-[#0F766E] font-semibold text-sm mb-3">
              <Users className="w-4 h-4" />
              For Citizens
            </div>
            <ul className="space-y-2.5 text-sm text-[#64748B]">
              {[
                'Submit issues with photos and browser geolocation or map pins',
                'See AI-generated summaries and recommended priority transparently',
                'Track status transitions from submitted to resolved',
                'Receive in-app updates and review uploaded completion evidence',
              ].map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-6">
            <div className="flex items-center gap-2 text-[#172554] font-semibold text-sm mb-3">
              <ClipboardCheck className="w-4 h-4" />
              For Administrators
            </div>
            <ul className="space-y-2.5 text-sm text-[#64748B]">
              {[
                'Inspect incidents on an interactive OpenStreetMap view',
                'Review potential duplicate candidates before dispatching teams',
                'Audit every AI tool input, output, duration, and error',
                'Approve, reject with reasons, assign teams, and verify completions',
              ].map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#172554] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Transparency notice */}
      <section id="transparency" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="card p-8 bg-[#F8FAFC] border-l-4 border-l-[#0F766E]">
          <div className="flex items-start gap-3">
            <Eye className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#101828]">Trust, Transparency &amp; Prototype Notice</h3>
              <p className="text-sm text-[#64748B] mt-2 leading-relaxed">
                CivicFix AI is a hackathon demonstration prototype. It is <strong>not</strong> affiliated with
                Pune Municipal Corporation or any official government authority. All departments, field teams,
                and seeded incidents are clearly labelled simulated records. AI observations are kept separate
                from citizen-submitted facts and human decisions, and no complaint is marked physically repaired
                unless an authorized administrator records and verifies completion.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#101828] text-slate-400 py-8 border-t border-[#172554]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-white font-semibold">
            <MapPin className="w-4 h-4 text-[#14B8A6]" />
            CivicFix AI — Smart Civic Issue Investigation Platform
          </div>
          <p>Prototype demonstration using simulated municipal data. Built with React, FastAPI, Supabase &amp; Gemini.</p>
        </div>
      </footer>
    </div>
  )
}
