import Link from 'next/link'
import Image from 'next/image'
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
  HeartHandshake,
} from 'lucide-react'

const HERO_PHOTOS = [
  '/care/rehab-1.jpg',
  '/care/rehab-2.jpg',
  '/care/rehab-3.jpg',
  '/care/rehab-4.jpg',
  '/care/rehab-5.jpg',
  '/care/rehab-6.jpg',
  '/care/rehab-7.jpg',
]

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
    <div className="landing-page min-h-screen bg-white text-gray-900">
      <header className="landing-header sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="landing-container flex items-center justify-between py-4">
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="RehabPro home">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white font-bold">
              R
            </span>
            <span className="text-xl font-bold tracking-tight text-gray-900">
              Rehab<span className="text-teal-600">Pro</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-gray-600 md:flex" aria-label="Main navigation">
            <a href="#features" className="transition hover:text-teal-700">
              Platform
            </a>
            <a href="#pricing" className="transition hover:text-teal-700">
              Plans
            </a>
            <a href="#security" className="transition hover:text-teal-700">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-2 py-2 text-sm font-medium text-gray-700 transition hover:text-teal-700 sm:px-3"
            >
              Sign In
            </Link>
            <Link
              href="/login?mode=register&plan=basic"
              className="rounded-lg bg-teal-700 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 sm:px-4"
            >
              <span className="sm:hidden">Get started</span>
              <span className="hidden sm:inline">Register centre</span>
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-container hero-grid">
            <div className="hero-copy">
              <div className="hero-eyebrow">
                <HeartHandshake aria-hidden="true" className="h-4 w-4" />
                Care coordination, made clearer
              </div>
              <h1>
                More time for care.
                <span> A clearer way to run your centre.</span>
              </h1>
              <p>
                Bring client records, therapy schedules, progress plans, and
                staff operations together in one thoughtful workspace—built for
                rehabilitation teams.
              </p>
              <div className="hero-actions">
                <Link
                  href="/login?mode=register&plan=professional"
                  className="hero-primary"
                >
                  Create your centre workspace
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <a href="#features" className="hero-secondary">
                  Explore the platform
                </a>
              </div>
              <div className="hero-assurance">
                <span><ShieldCheck aria-hidden="true" className="h-4 w-4" /> Private centre workspaces</span>
                <span>Designed around your care team</span>
              </div>
            </div>

            <div
              className="hero-visual"
              role="img"
              aria-label="A slideshow of rehabilitation teams supporting clients through therapy and care"
            >
              <div className="hero-slideshow" aria-hidden="true">
                {HERO_PHOTOS.map((photo, index) => (
                  <Image
                    key={photo}
                    src={photo}
                    alt=""
                    fill
                    sizes="(max-width: 900px) 100vw, 50vw"
                    className="hero-slide"
                    style={{ animationDelay: `${-index * 6}s` }}
                    preload={index === 0}
                  />
                ))}
              </div>
              <div className="hero-photo-shade" />
              <div className="hero-photo-label">
                <span className="hero-photo-icon"><HeartHandshake aria-hidden="true" className="h-5 w-5" /></span>
                <div>
                  <strong>People first. Progress together.</strong>
                  <span>Connected tools for every step of care.</span>
                </div>
              </div>
              <div className="hero-photo-tag">
                <span className="hero-live-dot" />
                Care that moves forward
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="landing-container landing-section">
          <div className="section-heading">
            <span className="section-kicker">One connected platform</span>
            <h2>Everything your care team needs, working together.</h2>
            <p>
              Keep clinical work and centre operations in sync, so your team
              can spend less time switching tools and more time supporting
              people.
            </p>
          </div>

          <div className="feature-grid">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <article key={feature.title} className="feature-card">
                  <div className="feature-icon">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section id="pricing" className="pricing-section">
          <div className="landing-container">
            <div className="section-heading">
              <span className="section-kicker">Straightforward pricing</span>
              <h2>Choose a plan that grows with your team.</h2>
              <p>
                Start with the tools you need today and find the right fit for
                your centre.
              </p>
            </div>

            <div className="plan-grid">
              {PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={`plan-card${plan.popular ? ' plan-card-popular' : ''}`}
                >
                  <div>
                    {plan.popular && (
                      <span className="plan-popular-label">Most popular</span>
                    )}
                    <h3>{plan.name}</h3>
                    <p className="plan-description">{plan.description}</p>

                    <div className="plan-price">
                      <span>{plan.price}</span>
                      {plan.period && <span>{plan.period}</span>}
                    </div>
                    <p className="plan-limit">{plan.limit}</p>

                    <ul className="plan-highlights">
                      {plan.highlights.map((item) => (
                        <li key={item}>
                          <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={`/login?mode=register&plan=${plan.id}`}
                    className={`plan-cta${plan.popular ? ' plan-cta-primary' : ''}`}
                  >
                    {plan.cta}
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="security" className="landing-container security-section">
          <div className="security-callout">
            <span className="security-icon"><ShieldCheck aria-hidden="true" className="h-6 w-6" /></span>
            <div>
              <span className="section-kicker">Privacy built in</span>
              <h2>Your centre&apos;s information stays yours.</h2>
              <p>
                Each rehabilitation centre operates in its own protected
                workspace, with organization-level access controls designed to
                keep client and staff information private.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p>© 2026 RehabPro Clinical &amp; Operations Platform.</p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link href="/login" className="transition hover:text-teal-700">
              Staff Sign In
            </Link>
            <Link
              href="/login?mode=register&plan=basic"
              className="transition hover:text-teal-700"
            >
              Register New Centre
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}