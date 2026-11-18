'use client'

import Link from 'next/link'
import { Suspense, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { useSearchParams } from 'next/navigation'
import { login, signupNewCentre } from './actions'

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
      className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white font-medium rounded-lg transition cursor-pointer"
    >
      {pending
        ? isRegistering
          ? 'Creating Centre...'
          : 'Signing In...'
        : isRegistering
          ? 'Create Centre & Sign In'
          : 'Sign In'}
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
    <div className="w-full max-w-md bg-white border border-gray-300 rounded-xl p-8 shadow-sm">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">RehabPro</h1>
        <Link
          href="/"
          className="text-xs font-medium text-teal-700 hover:underline"
        >
          ← Back to Home
        </Link>
      </div>

      <p className="text-sm text-gray-600 mt-1">
        {isRegistering
          ? 'Register a new rehabilitation centre'
          : 'Sign in to your clinical workspace'}
      </p>

      {/* Toggle Switch between Sign In & Register */}
      <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-lg mt-5">
        <button
          type="button"
          onClick={() => setIsRegistering(false)}
          className={`py-1.5 text-sm font-medium rounded-md transition cursor-pointer ${
            !isRegistering
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => setIsRegistering(true)}
          className={`py-1.5 text-sm font-medium rounded-md transition cursor-pointer ${
            isRegistering
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          New Centre
        </button>
      </div>

      {/* Error Alert Box */}
      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Form */}
      <form
        action={isRegistering ? signupNewCentre : login}
        className="mt-5 space-y-4"
      >
        {isRegistering && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Subscription Plan
              </label>
              <select
                name="plan"
                value={selectedPlan}
                onChange={(e) => setSelectedPlan(e.target.value as PlanTier)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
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

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Rehabilitation Centre Name
              </label>
              <input
                name="centreName"
                type="text"
                required
                placeholder="e.g. Mzuzu Rehab Centre"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Your Full Name
              </label>
              <input
                name="fullName"
                type="text"
                required
                placeholder="e.g. Dr. Chisomo Banda"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Email address
          </label>
          <input
            name="email"
            type="email"
            required
            placeholder="clinician@rehabpro.org"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Password (min. 6 characters)
          </label>
          <input
            name="password"
            type="password"
            minLength={6}
            required
            placeholder="••••••••"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <SubmitButton isRegistering={isRegistering} />
      </form>
    </div>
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
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Suspense
        fallback={
          <div className="w-full max-w-md bg-white border border-gray-300 rounded-xl p-8 text-center text-gray-500">
            Loading RehabPro...
          </div>
        }
      >
        <LoginSearchParamsReader />
      </Suspense>
    </div>
  )
}