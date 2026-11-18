import Link from 'next/link'
import {
  Activity,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileText,
  ShieldCheck,
  Users,
  ArrowRight,
} from 'lucide-react'

const FEATURES = [
  {
    title: 'Client Records & Assessments',
    description:
      'Centralized patient profiles, intake assessments, diagnostic uploads, and longitudinal clinical histories.',
    icon: FileText,
  },
  {
    title: 'Therapist Work Scheduling',
    description:
      'Session booking, clinician workload visibility, and automated follow-up reminders across therapy rooms.',
    icon: Calendar,
  },
  {
    title: 'IEPs & Progress Tracking',
    description:
      'Customizable Individualized Education & Rehabilitation Plans with measurable milestones and progress reports.',
    icon: Activity,
  },
  {
    title: 'Staff Directory & Leave Tracking',
    description:
      'Manage clinician certifications, live working-hour logs, leave balances, and shift conflict alerts.',
    icon: Users,
  },
  {
    title: 'Requisitions & Centre Events',
    description:
      'Streamline therapy equipment approvals, departmental budgets, and centre-wide outreach schedules.',
    icon: ClipboardCheck,
  },
  {
    title: 'Integrated Payroll & Multi-Tenancy',
    description:
      'Automated payslip generation tied to attendance and leave, backed by strict organization-level data isolation.',
    icon: CreditCard,
  },
]

const PLANS = [
  {
    id: 'basic',
    name: 'Basic',
    price: '$29',
    period: '/month',
    description: 'Essential clinical workflows for emerging rehabilitation practices.',
    limit: 'Up to 5 staff accounts',
    popular: false,
    cta: 'Start with Basic',
    highlights: [
      'Client records & assessment uploads',
      'Therapist session scheduling',
      'Standard IEP templates & progress notes',
      'Role-based access control',
    ],
  },
  {
    id: 'professional',
    name: 'Professional',
    price: '$79',
    period: '/month',
    description: 'Complete clinical and HR operations for growing multi-therapist centres.',
    limit: 'Up to 20 staff accounts',
    popular: true,
    cta: 'Start with Professional',
    highlights: [
      'Everything in Basic',
      'Visual IEP progress analytics & exports',
      'Staff leave & absence approval workflows',
      'Material & fund requisition tracking',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'Full-suite clinical, HR, and payroll management for large institutions.',
    limit: 'Unlimited staff accounts',
    popular: false,
    cta: 'Register Enterprise Centre',
    highlights: [
      'Everything in Professional',
      'Automated payroll & payslip register',
      'White-label centre logo & branding',
      'Dedicated onboarding & priority support',
    ],
  },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white font-bold">
              R
            </span>
            <span className="text-xl font-bold tracking-tight text-gray-900">
              Rehab<span className="text-teal-600">Pro</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-gray-600">
            <a href="#features" className="hover:text-teal-700 transition">
              Platform Modules
            </a>
            <a href="#pricing" className="hover:text-teal-700 transition">
              Pricing Plans
            </a>
            <a href="#security" className="hover:text-teal-700 transition">
              Data Isolation
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm font-medium text-gray-700 hover:text-teal-700 px-3 py-2 transition"
            >
              Sign In
            </Link>
            <Link
              href="/login?mode=register&plan=basic"
              className="text-sm font-medium bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg transition shadow-sm"
            >
              Register Centre
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-gradient-to-b from-teal-50/70 via-white to-white border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-6 py-20 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold mb-6">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              Multi-Tenant Clinical & Operations SaaS
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-gray-900 leading-tight">
              Run your entire rehabilitation centre from{' '}
              <span className="text-teal-600">one unified workspace.</span>
            </h1>

            <p className="mt-5 text-lg text-gray-600 leading-relaxed max-w-2xl">
              RehabPro brings client records, therapy schedules, and IEP progress tracking together with staff leave, requisitions, and payroll—built specifically for modern rehabilitation centres.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-4">
              <Link
                href="/login?mode=register&plan=professional"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold transition shadow-sm"
              >
                Create Your Centre Workspace
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#pricing"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-semibold transition"
              >
                Compare Plans
              </a>
            </div>
          </div>

          {/* Right Workspace Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-md">
              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                    Live Tenant Workspace
                  </p>
                  <p className="text-base font-bold text-gray-900 mt-0.5">
                    Clinical & Operations Overview
                  </p>
                </div>
                <span className="text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full">
                  RLS Protected
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <p className="text-xs text-gray-500">Active Clients</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">148</p>
                  <p className="text-xs text-teal-700 mt-1">IEPs up to date</p>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <p className="text-xs text-gray-500">Today&apos;s Sessions</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">34</p>
                  <p className="text-xs text-teal-700 mt-1">6 therapists active</p>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <p className="text-xs text-gray-500">Pending Leave</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">2</p>
                  <p className="text-xs text-gray-500 mt-1">Zero shift conflicts</p>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <p className="text-xs text-gray-500">Monthly Payroll</p>
                  <p className="text-2xl font-bold text-teal-700 mt-1">Ready</p>
                  <p className="text-xs text-gray-500 mt-1">Attendance synced</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section id="features" className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900">
            Built for both clinical care and centre administration
          </h2>
          <p className="mt-3 text-gray-600">
            Stop juggling disconnected spreadsheets for patient IEPs, therapist timetables, staff leave, and monthly payroll.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-12">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <div
                key={feature.title}
                className="p-6 rounded-xl border border-gray-200 bg-white hover:border-teal-300 transition shadow-sm"
              >
                <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm text-gray-600 leading-relaxed">
                  {feature.description}
                </p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Pricing Tiers Section */}
      <section id="pricing" className="bg-gray-50 border-t border-b border-gray-200 py-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-gray-900">
              Transparent plans that scale with your team
            </h2>
            <p className="mt-3 text-gray-600">
              Select a plan to provision your private rehabilitation centre workspace immediately.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-12 items-stretch">
            {PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-2xl p-8 bg-white flex flex-col justify-between ${
                  plan.popular
                    ? 'border-2 border-teal-600 shadow-lg relative'
                    : 'border border-gray-200 shadow-sm'
                }`}
              >
                <div>
                  {plan.popular && (
                    <span className="inline-block text-xs font-semibold uppercase tracking-wider bg-teal-600 text-white px-3 py-1 rounded-full mb-4">
                      Most Popular
                    </span>
                  )}
                  <h3 className="text-xl font-bold text-gray-900">{plan.name}</h3>
                  <p className="text-sm text-gray-600 mt-1">{plan.description}</p>

                  <div className="mt-6 flex items-baseline gap-1">
                    <span className="text-4xl font-bold text-gray-900">
                      {plan.price}
                    </span>
                    {plan.period && (
                      <span className="text-sm text-gray-500">{plan.period}</span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-teal-700 mt-2">
                    {plan.limit}
                  </p>

                  <ul className="mt-6 space-y-3 border-t border-gray-100 pt-6">
                    {plan.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm text-gray-700"
                      >
                        <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/login?mode=register&plan=${plan.id}`}
                  className={`mt-8 w-full py-3 px-4 rounded-lg text-center text-sm font-semibold transition ${
                    plan.popular
                      ? 'bg-teal-600 hover:bg-teal-700 text-white'
                      : 'bg-gray-900 hover:bg-gray-800 text-white'
                  }`}
                >
                  {plan.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Tenant Security Callout */}
      <section id="security" className="max-w-5xl mx-auto px-6 py-16 text-center">
        <div className="p-8 rounded-2xl bg-teal-900 text-white">
          <h2 className="text-2xl font-bold">
            Strict Multi-Tenant Isolation by Design
          </h2>
          <p className="mt-2 text-sm text-teal-100 max-w-2xl mx-auto leading-relaxed">
            Every rehabilitation centre operates inside an isolated database tenant protected by PostgreSQL Row Level Security (RLS) and role-based permissions—ensuring client records and staff payroll never cross organizational boundaries.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-200 py-8 px-6 text-sm text-gray-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 RehabPro Clinical & Operations Platform.</p>
          <div className="flex items-center gap-6">
            <Link href="/login" className="hover:text-teal-700 transition">
              Staff Sign In
            </Link>
            <Link
              href="/login?mode=register&plan=basic"
              className="hover:text-teal-700 transition"
            >
              Register New Centre
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}