import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { LogOut } from 'lucide-react'
import { createClient } from '../../utils/supabase/server'
import { DashboardNav } from '../../components/DashboardNav'

export const instant = false

async function WorkspaceShell({ children }: { children: React.ReactNode }) {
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
    .select(
      'full_name, role, status, organizations(name, tagline, logo_url, primary_color, subscription_plan)'
    )
    .eq('id', user.id)
    .single()

  if (profile?.status === 'offboarded') {
    await supabase.auth.signOut()
    redirect('/login?error=Your+workspace+access+has+been+revoked')
  }

  const org = Array.isArray(profile?.organizations)
    ? profile?.organizations[0]
    : profile?.organizations

  const centreName = org?.name || 'RehabPro'
  const tagline = org?.tagline || 'Clinical Workspace'
  const logoUrl = org?.logo_url || null
  const brandColor = org?.primary_color || '#0d9488'
  const planName = org?.subscription_plan || 'Basic'

  async function handleSignOut() {
    'use server'
    const supabaseServer = await createClient()
    await supabaseServer.auth.signOut()
    redirect('/login')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      {/* Top Accent Bar */}
      <div
        className="h-1 w-full md:hidden"
        style={{ backgroundColor: brandColor }}
      />

      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-gray-200 flex flex-col shrink-0">
        {/* White-Label Brand Header */}
        <div
          className="p-4 border-b border-gray-100 flex items-center gap-3"
          style={{ borderTop: `3px solid ${brandColor}` }}
        >
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={centreName}
              className="w-10 h-10 rounded-lg object-contain border border-gray-200 bg-white p-1 shrink-0"
            />
          ) : (
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-lg shrink-0"
              style={{ backgroundColor: brandColor }}
            >
              {centreName.slice(0, 1).toUpperCase()}
            </div>
          )}

          <div className="min-w-0">
            <p className="font-bold text-sm text-gray-900 truncate">
              {centreName}
            </p>
            <p className="text-[11px] text-gray-500 truncate">{tagline}</p>
          </div>
        </div>

        {/* Navigation Links */}
        <DashboardNav accentColor={brandColor} />

        {/* User Profile & Sign Out Footer */}
        <div className="p-3 border-t border-gray-100 bg-gray-50/70 space-y-2.5">
          <div className="px-2">
            <p className="text-xs font-bold text-gray-900 truncate">
              {profile?.full_name || user.email}
            </p>
            <div className="flex items-center justify-between text-[11px] text-gray-500 mt-0.5">
              <span className="capitalize">
                {profile?.role?.replace('_', ' ') || 'Staff'}
              </span>
              <span className="font-semibold uppercase text-[10px] px-1.5 py-0.5 rounded bg-white border border-gray-200">
                {planName}
              </span>
            </div>
          </div>

          <form action={handleSignOut}>
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-gray-700 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
        {children}
      </main>
    </div>
  )
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center text-sm text-gray-500">
          Loading clinical workspace...
        </div>
      }
    >
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  )
}