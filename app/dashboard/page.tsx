import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Users, FileText, ArrowRight, ArrowUpRight } from 'lucide-react'
import { createClient } from '../../utils/supabase/server'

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
      <section className="dashboard-overview-hero">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="dashboard-overview-greeting">
            <p className="dashboard-eyebrow">Your care workspace</p>
            <h1 className="text-2xl font-bold text-gray-900">
              Welcome back, {profile?.full_name || user.email}
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              A clear view of your team, clients, and clinical work.
            </p>
          </div>

          <Link
            href="/dashboard/clients"
            className="dashboard-primary-action"
          >
            Open Client Records
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="dashboard-workspace-facts">
          <div className="dashboard-fact-card">
            <p className="dashboard-fact-label">
              Rehabilitation Centre
            </p>
            <p className="dashboard-fact-value">
              {org?.name || 'No Centre Linked'}
            </p>
          </div>

          <div className="dashboard-fact-card">
            <p className="dashboard-fact-label">
              Your Access Role
            </p>
            <p className="dashboard-fact-value dashboard-fact-value-accent capitalize">
              {profile?.role?.replace('_', ' ') || 'Staff'}
            </p>
          </div>

          <div className="dashboard-fact-card">
            <p className="dashboard-fact-label">
              Subscription Plan
            </p>
            <p className="dashboard-fact-value capitalize">
              {org?.subscription_plan || 'Basic'} ({org?.max_users || 5} users
              max)
            </p>
          </div>
        </div>
      </section>

      <section className="dashboard-stat-grid" aria-label="Clinical overview">
        <Link
          href="/dashboard/clients"
          className="dashboard-stat-card"
        >
          <div className="dashboard-stat-heading">
            <span className="dashboard-stat-icon" aria-hidden="true">
              <Users className="h-4 w-4" />
            </span>
            <span className="dashboard-stat-category">Client care</span>
            <ArrowUpRight className="dashboard-stat-open" aria-hidden="true" />
          </div>
          <div className="dashboard-stat-value-row">
            <div>
              <p className="dashboard-stat-label">Registered clients</p>
              <p className="dashboard-stat-value">{clientCount ?? 0}</p>
            </div>
            <div className="dashboard-stat-orbit" aria-hidden="true">
              <Users className="h-7 w-7" />
            </div>
          </div>
          <div className="dashboard-stat-divider" />
          <div className="dashboard-stat-footer">
            <span>Manage client records</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </div>
        </Link>

        <Link
          href="/dashboard/clients"
          className="dashboard-stat-card dashboard-stat-card-secondary"
        >
          <div className="dashboard-stat-heading">
            <span className="dashboard-stat-icon" aria-hidden="true">
              <FileText className="h-4 w-4" />
            </span>
            <span className="dashboard-stat-category">Clinical quality</span>
            <ArrowUpRight className="dashboard-stat-open" aria-hidden="true" />
          </div>
          <div className="dashboard-stat-value-row">
            <div>
              <p className="dashboard-stat-label">Clinical assessments</p>
              <p className="dashboard-stat-value">{assessmentCount ?? 0}</p>
            </div>
            <div className="dashboard-stat-orbit" aria-hidden="true">
              <FileText className="h-7 w-7" />
            </div>
          </div>
          <div className="dashboard-stat-divider" />
          <div className="dashboard-stat-footer">
            <span>Explore client assessments</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </div>
        </Link>
      </section>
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