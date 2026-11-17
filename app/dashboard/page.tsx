import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '../../utils/supabase/server'

async function DashboardContent() {
  await connection()
  const supabase = await createClient()

  // 1. Check if someone is logged in
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // 2. Look up their staff profile and their Rehabilitation Centre
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role, status, organizations(name, subscription_plan, max_users)')
    .eq('id', user.id)
    .single()

  // Handle the organization object safely
  const org = Array.isArray(profile?.organizations)
    ? profile?.organizations[0]
    : profile?.organizations

  // 3. Action to log out
  async function handleSignOut() {
    'use server'
    const supabase = await createClient()
    await supabase.auth.signOut()
    redirect('/login')
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div>
          <span className="text-xl font-bold text-teal-700">RehabPro</span>
          <span className="ml-3 text-xs font-medium bg-teal-50 text-teal-700 px-2.5 py-1 rounded-full border border-teal-200">
            v0.1.0 Foundation
          </span>
        </div>

        <form action={handleSignOut}>
          <button
            type="submit"
            className="text-sm font-medium text-gray-600 hover:text-red-600 border border-gray-300 px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            Sign Out
          </button>
        </form>
      </header>

      {/* Main Workspace Area */}
      <main className="max-w-5xl mx-auto p-6 mt-6">
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome, {profile?.full_name || user.email}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Your multi-tenant workspace and role permissions are active.
          </p>

          {/* Centre & Role Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs font-medium text-gray-500 uppercase">
                Rehabilitation Centre
              </p>
              <p className="text-lg font-semibold text-gray-900 mt-1">
                {org?.name || 'No Centre Linked'}
              </p>
            </div>

            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs font-medium text-gray-500 uppercase">
                Your Access Role
              </p>
              <p className="text-lg font-semibold text-teal-700 mt-1 capitalize">
                {profile?.role?.replace('_', ' ') || 'Staff'}
              </p>
            </div>

            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs font-medium text-gray-500 uppercase">
                Subscription Plan
              </p>
              <p className="text-lg font-semibold text-gray-900 mt-1 capitalize">
                {org?.subscription_plan || 'Basic'} ({org?.max_users || 5} users max)
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-500">
          Loading your clinical workspace...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  )
}