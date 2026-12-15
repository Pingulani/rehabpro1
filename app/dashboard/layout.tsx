import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '../../utils/supabase/server'
import { DashboardNav } from '../../components/DashboardNav'
import { DashboardHeader } from '../../components/DashboardHeader'
import type { DashboardRole } from './access'

export const instant = false

async function DashboardNavigation() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return <DashboardNav role={null} />

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  return <DashboardNav role={(profile?.role as DashboardRole | null) || null} />
}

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
    .select('full_name, role, avatar_path, organizations(name)')
    .eq('id', user.id)
    .single()

  const org = Array.isArray(profile?.organizations)
    ? profile?.organizations[0]
    : profile?.organizations
  const accountName = profile?.full_name || user.email || 'Staff member'
  const initials = accountName
    .split(/\s+/)
    .slice(0, 2)
    .map((part: string) => part[0])
    .join('')
    .toUpperCase()
  let avatarUrl: string | null = null

  if (profile?.avatar_path) {
    const { data, error } = await supabase.storage
      .from('rehabpro-profile-photos')
      .createSignedUrl(profile.avatar_path, 60 * 60 * 24)

    if (error) {
      console.error('Unable to create the account profile photo URL:', error)
    } else {
      avatarUrl = data.signedUrl
    }
  }

  async function handleSignOut() {
    'use server'
    const supabase = await createClient()
    await supabase.auth.signOut()
    redirect('/login')
  }

  return (
    <div className="dashboard-sidebar-account">
      <div
        className="dashboard-account-avatar"
        aria-hidden="true"
        style={avatarUrl ? { backgroundImage: `url("${avatarUrl}")` } : undefined}
      >
        {!avatarUrl && initials}
      </div>
      <div className="dashboard-account-details">
        <Link
          href="/dashboard/profile"
          className="dashboard-account-link"
          aria-label={`Open profile settings for ${accountName}`}
        >
          <p className="text-sm font-semibold text-gray-900 truncate">
            {accountName}
          </p>
          <p className="text-xs text-gray-500 capitalize truncate">
            {profile?.role?.replace('_', ' ') || 'Staff'} ·{' '}
            {org?.name || 'RehabPro Centre'}
          </p>
        </Link>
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

          <Suspense
            fallback={
              <div className="dashboard-sidebar-nav flex-1 px-3 py-4 text-xs text-gray-400">
                Loading navigation...
              </div>
            }
          >
            <DashboardNavigation />
          </Suspense>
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
          <DashboardHeader />

          <main className="dashboard-page max-w-6xl w-full mx-auto p-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}