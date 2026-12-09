import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '../../utils/supabase/server'
import { DashboardNav } from '../../components/DashboardNav'

export const instant = false

async function HeaderSessionInfo() {
  await connection()
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role, organizations(name)')
    .eq('id', user.id)
    .single()

  const org = Array.isArray(profile?.organizations)
    ? profile?.organizations[0]
    : profile?.organizations

  async function handleSignOut() {
    'use server'
    const supabase = await createClient()
    await supabase.auth.signOut()
    redirect('/login')
  }

  return (
    <div className="flex items-center gap-4">
      <div className="hidden sm:block text-right">
        <p className="text-sm font-semibold text-gray-900">
          {org?.name || 'RehabPro Centre'}
        </p>
        <p className="text-xs text-gray-500 capitalize">
          {profile?.full_name || user.email} ·{' '}
          {profile?.role?.replace('_', ' ') || 'Staff'}
        </p>
      </div>

      <form action={handleSignOut}>
        <button
          type="submit"
          className="text-sm font-medium text-gray-600 hover:text-red-600 border border-gray-300 px-3 py-1.5 rounded-lg transition cursor-pointer"
        >
          Sign Out
        </button>
      </form>
    </div>
  )
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      {/* Left Sidebar */}
      <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-gray-200 flex flex-col shrink-0">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-white text-sm font-bold">
              R
            </span>
            <span className="text-lg font-bold text-gray-900">
              Rehab<span className="text-teal-600">Pro</span>
            </span>
          </Link>
          <span className="text-[11px] font-medium bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full border border-teal-200">
            v0.3.0
          </span>
        </div>

        <DashboardNav />
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between">
          <p className="text-xs font-medium text-gray-500">
            Multi-Tenant Clinical &amp; Operations Portal
          </p>

          <Suspense
            fallback={
              <div className="text-xs text-gray-400">Loading profile...</div>
            }
          >
            <HeaderSessionInfo />
          </Suspense>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto p-6">{children}</main>
      </div>
    </div>
  )
}