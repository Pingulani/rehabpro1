import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import {
  setInitialPassword,
  signOutFromPasswordSetup,
} from './actions'
import { createClient } from '../../utils/supabase/server'
import { PasswordInput } from '../../components/PasswordInput'

export const instant = false

const ERROR_MESSAGES: Record<string, string> = {
  'invalid-password': 'Choose a password between 6 and 128 characters.',
  'password-mismatch': 'The passwords do not match.',
  'password-update-failed':
    'We could not finish setting your password. Please try again.',
  'account-service-unavailable':
    'Password setup is temporarily unavailable. Contact your Centre Administrator.',
  'sign-out-failed': 'We could not sign you out. Please try again.',
}

export default async function SetupPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  await connection()
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect('/login?error=Please+sign+in+to+continue')
  }

  if (user.app_metadata.force_password_change !== true) {
    redirect('/dashboard')
  }

  const errorMessage = params.error
    ? ERROR_MESSAGES[params.error]
    : undefined

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <section className="mx-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <KeyRound aria-hidden="true" className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold text-teal-700">Account security</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Set your personal password
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Your Centre Administrator created your account with a temporary
          password. Choose a new password before continuing to RehabPro.
        </p>

        {errorMessage && (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorMessage}
          </p>
        )}

        <form action={setInitialPassword} className="mt-6 grid gap-4">
          <div className="grid gap-1.5 text-sm font-medium text-slate-700">
            <label htmlFor="new-password">New password</label>
            <PasswordInput
              id="new-password"
              name="password"
              required
              minLength={6}
              maxLength={128}
              autoComplete="new-password"
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3 pr-12 text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
          <div className="grid gap-1.5 text-sm font-medium text-slate-700">
            <label htmlFor="confirm-new-password">Confirm new password</label>
            <PasswordInput
              id="confirm-new-password"
              name="confirmation"
              required
              minLength={6}
              maxLength={128}
              autoComplete="new-password"
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3 pr-12 text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
          <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
            <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            Use at least 6 characters and do not share your password.
          </p>
          <button
            type="submit"
            className="mt-1 min-h-11 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800"
          >
            Set password and continue
          </button>
        </form>

        <form action={signOutFromPasswordSetup} className="mt-3">
          <button
            type="submit"
            className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
            Sign out
          </button>
        </form>
      </section>
    </main>
  )
}
