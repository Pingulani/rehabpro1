import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '../../utils/supabase/server'
import { DashboardNav } from '../../components/DashboardNav'

export const instant = false

async function DashboardOverviewContent() {
  await connection()
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const [{ data: profile }, { count: clientCount }, { count: assessmentCount }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select(
          'full_name, role, status, organizations(name, subscription_plan, max_users)'
        )
        .eq('id', user.id)
        .single(),
      supabase.from('clients').select('*', { count: 'exact', head: true }),
      supabase
        .from('client_assessments')
        .select('*', { count: 'exact', head: true }),
    ])

  const org = Array.isArray(profile?.organizations)
    ? profile?.organizations[0]
    : profile?.organizations

  return (
    <div className="space-y-6">
      {/* Welcome & Tenant Summary */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Welcome, {profile?.full_name || user.email}
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Your multi-tenant workspace and role permissions are active.
            </p>
          </div>

          <Link
            href="/dashboard/clients"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition"
          >
            Open Client Records
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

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
              {org?.subscription_plan || 'Basic'} ({org?.max_users || 5} users
              max)
            </p>
          </div>
        </div>
      </div>

      {/* Clinical Module Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          href="/dashboard/clients"
          className="bg-white border border-gray-200 hover:border-teal-300 rounded-xl p-5 shadow-sm transition flex items-center justify-between"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Registered Clients
            </p>
            <p className="text-3xl font-bold text-gray-900 mt-1">
              {clientCount ?? 0}
            </p>
            <p className="text-xs text-teal-700 mt-1">
              Manage profiles &amp; intake records →
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </Link>

        <Link
          href="/dashboard/clients"
          className="bg-white border border-gray-200 hover:border-teal-300 rounded-xl p-5 shadow-sm transition flex items-center justify-between"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Clinical Assessments
            </p>
            <p className="text-3xl font-bold text-gray-900 mt-1">
              {assessmentCount ?? 0}
            </p>
            <p className="text-xs text-teal-700 mt-1">
              Uploaded evaluations &amp; shared reports →
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
        </Link>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading clinical overview...
        </div>
      }
    >
      <DashboardOverviewContent />
    </Suspense>
  )
}