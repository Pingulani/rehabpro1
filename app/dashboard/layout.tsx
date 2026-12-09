import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '../../utils/supabase/server'
import { DashboardNav } from '../../components/DashboardNav'

export const instant = false

async function SidebarSessionInfo() {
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
    <div className="dashboard-sidebar-account">
      <div className="dashboard-account-avatar" aria-hidden="true">
        {(profile?.full_name || user.email || 'S')
          .split(/\s+/)
          .slice(0, 2)
          .map((part: string) => part[0])
          .join('')
          .toUpperCase()}
      </div>
      <div className="dashboard-account-details">
        <p className="text-sm font-semibold text-gray-900 truncate">
          {profile?.full_name || user.email}
        </p>
        <p className="text-xs text-gray-500 capitalize truncate">
          {profile?.role?.replace('_', ' ') || 'Staff'} ·{' '}
          {org?.name || 'RehabPro Centre'}
        </p>
      </div>
      <form action={handleSignOut}>
        <button type="submit" className="dashboard-sign-out">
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
    <div className="dashboard-workspace">
      <div className="dashboard-shell">
        <aside className="dashboard-sidebar">
          <div className="dashboard-sidebar-header">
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
          <Suspense
            fallback={
              <div className="dashboard-sidebar-account text-xs text-gray-400">
                Loading profile...
              </div>
            }
          >
            <SidebarSessionInfo />
          </Suspense>
        </aside>

        <div className="dashboard-content">
          <header className="dashboard-toolbar">
            <p className="text-xs font-medium text-gray-500">
              Multi-Tenant Clinical &amp; Operations Portal
            </p>
          </header>

          <main className="dashboard-page max-w-6xl w-full mx-auto p-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}