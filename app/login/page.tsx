'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { login, signupNewCentre } from './actions'

function LoginForm() {
  const searchParams = useSearchParams()
  const error = searchParams.get('error')
  const [isRegistering, setIsRegistering] = useState(false)

  return (
    <div className="w-full max-w-md bg-white border border-gray-300 rounded-xl p-8 shadow-sm">
      <h1 className="text-2xl font-bold text-gray-900">RehabPro</h1>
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
          className={`py-1.5 text-sm font-medium rounded-md transition ${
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
          className={`py-1.5 text-sm font-medium rounded-md transition ${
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

        <button
          type="submit"
          className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-lg transition cursor-pointer"
        >
          {isRegistering ? 'Create Centre & Sign In' : 'Sign In'}
        </button>
      </form>
    </div>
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
        <LoginForm />
      </Suspense>
    </div>
  )
}