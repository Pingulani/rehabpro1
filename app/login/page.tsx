'use client'

import Link from 'next/link'
import { Suspense, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  HeartHandshake,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { login, signupNewCentre } from './actions'
import { PasswordInput } from '../../components/PasswordInput'

type PlanTier = 'basic' | 'professional' | 'enterprise'

function normalizePlan(raw: string | null): PlanTier {
  if (raw === 'professional' || raw === 'enterprise') return raw
  return 'basic'
}

function SubmitButton({ isRegistering }: { isRegistering: boolean }) {
  const { pending } = useFormStatus()

  return (
    <button
      type="submit"
      disabled={pending}
      className="auth-submit"
    >
      <span>
        {pending
          ? isRegistering
            ? 'Creating centre...'
            : 'Signing in...'
          : isRegistering
            ? 'Create centre & sign in'
            : 'Sign in to your workspace'}
      </span>
      <ArrowRight aria-hidden="true" className="h-4 w-4" />
    </button>
  )
}

function LoginFormInner({
  initialRegister,
  initialPlan,
  error,
}: {
  initialRegister: boolean
  initialPlan: PlanTier
  error: string | null
}) {
  const [isRegistering, setIsRegistering] = useState(initialRegister)
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>(initialPlan)

  return (
    <main className="auth-page">
      <div className="auth-background" aria-hidden="true">
        <Image
          src="/care/rehab-4.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="auth-background-image"
        />
        <div className="auth-background-shade" />
      </div>
      <div className="auth-orb auth-orb-one" aria-hidden="true" />
      <div className="auth-orb auth-orb-two" aria-hidden="true" />

      <div className="auth-shell">
        <aside className="auth-visual">
          <Link href="/" className="auth-visual-brand" aria-label="RehabPro home">
            <span className="auth-brand-mark">R</span>
            <span>Rehab<span>Pro</span></span>
          </Link>

          <div className="auth-visual-content">
            <span className="auth-visual-kicker">
              <HeartHandshake aria-hidden="true" className="h-4 w-4" />
              Better care, together
            </span>
            <h2>Every step forward matters.</h2>
            <p>
              One thoughtful workspace to support your clients, your care team,
              and the work that brings them together.
            </p>
            <div className="auth-visual-proof">
              <span className="auth-proof-icon">
                <ShieldCheck aria-hidden="true" className="h-4 w-4" />
              </span>
              <span>
                <strong>Care-team focused</strong>
                <small>Private, connected centre workspace</small>
              </span>
            </div>
          </div>

          <span className="auth-visual-caption">
            Rehabilitation is a journey. We help your team move it forward.
          </span>
        </aside>

        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-panel-top">
            <Link href="/" className="auth-mobile-brand" aria-label="RehabPro home">
              <span className="auth-brand-mark">R</span>
              <span>Rehab<span>Pro</span></span>
            </Link>
            <Link href="/" className="auth-back">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Back to website</span>
            </Link>
          </div>

          <div key={isRegistering ? 'register-heading' : 'signin-heading'} className="auth-heading">
            <span className="auth-heading-kicker">
              {isRegistering ? 'Start with RehabPro' : 'Your care workspace'}
            </span>
            <h1 id="auth-title">
              {isRegistering ? 'Create your centre' : 'Welcome back'}
            </h1>
            <p>
              {isRegistering
                ? 'Set up your rehabilitation centre workspace in just a few steps.'
                : 'Sign in to continue caring for your clients and team.'}
            </p>
          </div>

          <div className="auth-switch" aria-label="Choose an account option">
            <span
              className={`auth-switch-indicator${isRegistering ? ' auth-switch-register' : ''}`}
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => setIsRegistering(false)}
              aria-pressed={!isRegistering}
              className={`auth-switch-option${!isRegistering ? ' auth-switch-selected' : ''}`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setIsRegistering(true)}
              aria-pressed={isRegistering}
              className={`auth-switch-option${isRegistering ? ' auth-switch-selected' : ''}`}
            >
              New centre
            </button>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <form
            action={isRegistering ? signupNewCentre : login}
            className="auth-form"
          >
            {isRegistering && (
              <div key="register-fields" className="auth-extra-fields">
                <div className="auth-field">
                  <label htmlFor="plan">Subscription plan</label>
                  <div className="auth-input-wrap">
                    <ShieldCheck aria-hidden="true" className="auth-input-icon" />
                    <select
                      id="plan"
                      name="plan"
                      value={selectedPlan}
                      onChange={(e) => setSelectedPlan(e.target.value as PlanTier)}
                      className="auth-input auth-select"
                    >
                      <option value="basic">Basic — $29/mo (Up to 5 users)</option>
                      <option value="professional">
                        Professional — $79/mo (Up to 20 users)
                      </option>
                      <option value="enterprise">
                        Enterprise — Custom (Unlimited users)
                      </option>
                    </select>
                  </div>
                </div>

                <div className="auth-field">
                  <label htmlFor="centreName">Rehabilitation centre name</label>
                  <div className="auth-input-wrap">
                    <Building2 aria-hidden="true" className="auth-input-icon" />
                    <input
                      id="centreName"
                      name="centreName"
                      type="text"
                      required
                      autoComplete="organization"
                      placeholder="e.g. Mzuzu Rehab Centre"
                      className="auth-input"
                    />
                  </div>
                </div>

                <div className="auth-field">
                  <label htmlFor="fullName">Your full name</label>
                  <div className="auth-input-wrap">
                    <UserRound aria-hidden="true" className="auth-input-icon" />
                    <input
                      id="fullName"
                      name="fullName"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="e.g. Dr. Chisomo Banda"
                      className="auth-input"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="email">Email address</label>
              <div className="auth-input-wrap">
                <Mail aria-hidden="true" className="auth-input-icon" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@rehabcentre.org"
                  className="auth-input"
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <PasswordInput
                id="password"
                name="password"
                leadingIcon={
                  <LockKeyhole aria-hidden="true" className="auth-input-icon" />
                }
                minLength={6}
                required
                autoComplete={isRegistering ? 'new-password' : 'current-password'}
                placeholder="At least 6 characters"
                className="auth-input auth-password-input"
                wrapperClassName="auth-input-wrap"
                toggleClassName="auth-password-toggle"
              />
              <span className="auth-field-hint">
                {isRegistering
                  ? 'Use at least 6 characters.'
                  : 'Use the password linked to your account.'}
              </span>
            </div>

            {isRegistering && (
              <div className="auth-field">
                <label htmlFor="confirmPassword">Confirm password</label>
                <PasswordInput
                  id="confirmPassword"
                  name="confirmPassword"
                  leadingIcon={
                    <LockKeyhole
                      aria-hidden="true"
                      className="auth-input-icon"
                    />
                  }
                  minLength={6}
                  required
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  className="auth-input auth-password-input"
                  wrapperClassName="auth-input-wrap"
                  toggleClassName="auth-password-toggle"
                />
              </div>
            )}

            <SubmitButton isRegistering={isRegistering} />
          </form>

          <p className="auth-privacy-note">
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            Your centre workspace is private and protected.
          </p>
        </section>
      </div>
    </main>
  )
}

function LoginSearchParamsReader() {
  const searchParams = useSearchParams()
  const error = searchParams.get('error')
  const mode = searchParams.get('mode') === 'register' ? 'register' : 'signin'
  const plan = normalizePlan(searchParams.get('plan'))

  return (
    <LoginFormInner
      key={`${mode}-${plan}`}
      initialRegister={mode === 'register'}
      initialPlan={plan}
      error={error}
    />
  )
}

export default function LoginPage() {
  return (
    <div className="login-page-root">
      <Suspense
        fallback={
          <div className="auth-loading">
            <span className="auth-brand-mark">R</span>
            Loading your workspace...
          </div>
        }
      >
        <LoginSearchParamsReader />
      </Suspense>
    </div>
  )
}