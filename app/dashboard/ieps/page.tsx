import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Activity, ArrowRight, CheckCircle2, Plus, Target } from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import { createClientIep } from './actions'

export const instant = false

interface ClientOption {
  id: string
  client_code: string
  full_name: string
  therapy_category: string
}

interface GoalSummary {
  id: string
  progress_percent: number
  status: string
}

interface IepRow {
  id: string
  template_name: string
  title: string
  start_date: string
  review_date: string | null
  status: string
  clients:
    | { id: string; full_name: string; client_code: string }
    | { id: string; full_name: string; client_code: string }[]
    | null
  profiles:
    | { full_name: string }
    | { full_name: string }[]
    | null
  iep_goals: GoalSummary[] | null
}

const IEP_TEMPLATES = [
  'Motor & Mobility Rehabilitation',
  'Speech & Language Development',
  'Occupational & Daily Living',
  'Behavioral & Cognitive Support',
  'Custom Multidisciplinary Plan',
]

function IepStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    draft: 'bg-amber-50 text-amber-700 border-amber-200',
    completed: 'bg-teal-50 text-teal-700 border-teal-200',
    archived: 'bg-gray-100 text-gray-600 border-gray-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.active
      }`}
    >
      {status}
    </span>
  )
}

async function IepsDirectoryContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    status?: string
    new?: string
    error?: string
    clientId?: string
  }>
}) {
  await connection()
  const params = await searchParamsPromise
  const statusFilter = params.status || 'all'
  const showNewForm = params.new === '1'
  const errorMessage = params.error
  const preselectedClientId = params.clientId || ''

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const todayIso = new Date().toISOString().split('T')[0]

  const [{ data: clientsData }, { data: iepsData }] = await Promise.all([
    supabase
      .from('clients')
      .select('id, client_code, full_name, therapy_category')
      .neq('status', 'discharged')
      .order('full_name', { ascending: true }),
    supabase
      .from('client_ieps')
      .select(
        'id, template_name, title, start_date, review_date, status, clients(id, full_name, client_code), profiles!client_ieps_lead_therapist_id_fkey(full_name), iep_goals(id, progress_percent, status)'
      )
      .order('created_at', { ascending: false }),
  ])

  const clients = (clientsData as ClientOption[] | null) || []
  const allIeps = (iepsData as IepRow[] | null) || []

  const filteredIeps =
    statusFilter === 'all'
      ? allIeps
      : allIeps.filter((plan) => plan.status === statusFilter)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            IEPs &amp; Progress Tracking
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Individualized Education &amp; Rehabilitation Plans, measurable
            goals, and printable progress reports.
          </p>
        </div>

        <Link
          href={showNewForm ? '/dashboard/ieps' : '/dashboard/ieps?new=1'}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition shadow-sm"
        >
          <Plus className="w-4 h-4" />
          {showNewForm ? 'Close Plan Builder' : 'Create New IEP'}
        </Link>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Create New IEP Plan Form */}
      {showNewForm && (
        <div className="bg-white border border-teal-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900">
            New Individualized Education &amp; Rehabilitation Plan (IEP)
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Choose a clinical template to auto-seed measurable rehabilitation
            goals or start from scratch.
          </p>

          {clients.length === 0 ? (
            <div className="mt-4 p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-2">
              <p className="font-semibold">No active clients found</p>
              <p>Register an active client before creating an IEP plan.</p>
              <Link
                href="/dashboard/clients?new=1"
                className="inline-block font-semibold text-teal-700 underline"
              >
                + Register a Client first
              </Link>
            </div>
          ) : (
            <form
              action={createClientIep}
              className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Client *
                </label>
                <select
                  name="clientId"
                  required
                  defaultValue={
                    clients.some((client) => client.id === preselectedClientId)
                      ? preselectedClientId
                      : ''
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.full_name} ({client.client_code}) —{' '}
                      {client.therapy_category}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Clinical IEP Template *
                </label>
                <select
                  name="templateName"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {IEP_TEMPLATES.map((tpl) => (
                    <option key={tpl} value={tpl}>
                      {tpl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  IEP Plan Title *
                </label>
                <input
                  name="title"
                  type="text"
                  required
                  placeholder="e.g. Q1–Q2 Functional Mobility & Independence Plan"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Plan Start Date *
                </label>
                <input
                  name="startDate"
                  type="date"
                  required
                  defaultValue={todayIso}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Review Date
                </label>
                <input
                  name="reviewDate"
                  type="date"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Multidisciplinary Plan Focus &amp; Accommodations
                </label>
                <textarea
                  name="summaryNotes"
                  rows={2}
                  placeholder="Key clinical priorities, home-program recommendations, or assistive accommodations..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="seedTemplateGoals"
                    defaultChecked
                    className="rounded border-gray-300 text-teal-600 focus:ring-teal-600"
                  />
                  <span>
                    Auto-populate measurable starter goals from selected template
                  </span>
                </label>

                <div className="flex items-center gap-3">
                  <Link
                    href="/dashboard/ieps"
                    className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                  >
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
                  >
                    Create IEP Plan
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Status Filter Pills */}
      <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `All Plans (${allIeps.length})` },
          {
            id: 'active',
            label: `Active (${allIeps.filter((p) => p.status === 'active').length})`,
          },
          {
            id: 'completed',
            label: `Completed (${allIeps.filter((p) => p.status === 'completed').length})`,
          },
          {
            id: 'draft',
            label: `Draft (${allIeps.filter((p) => p.status === 'draft').length})`,
          },
        ].map((tab) => (
          <Link
            key={tab.id}
            href={
              tab.id === 'all'
                ? '/dashboard/ieps'
                : `/dashboard/ieps?status=${tab.id}`
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              statusFilter === tab.id
                ? 'bg-teal-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* IEPs Grid */}
      {filteredIeps.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-12 text-center">
          <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-3">
            <Activity className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-gray-900">
            No IEP plans found
          </h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
            Create an Individualized Education &amp; Rehabilitation Plan to set
            measurable client milestones and track visual progress.
          </p>
          <Link
            href="/dashboard/ieps?new=1"
            className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" />
            Create First IEP
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredIeps.map((plan) => {
            const client = Array.isArray(plan.clients)
              ? plan.clients[0]
              : plan.clients
            const therapist = Array.isArray(plan.profiles)
              ? plan.profiles[0]
              : plan.profiles
            const goals = plan.iep_goals || []
            const totalGoals = goals.length
            const achievedGoals = goals.filter(
              (g) => g.status === 'achieved' || g.progress_percent === 100
            ).length
            const avgProgress =
              totalGoals > 0
                ? Math.round(
                    goals.reduce((sum, g) => sum + g.progress_percent, 0) /
                      totalGoals
                  )
                : 0

            return (
              <div
                key={plan.id}
                className="bg-white border border-gray-200 hover:border-teal-300 rounded-xl p-6 shadow-sm flex flex-col justify-between space-y-4 transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full">
                      {plan.template_name}
                    </span>
                    <IepStatusBadge status={plan.status} />
                  </div>

                  <div>
                    <h2 className="text-lg font-bold text-gray-900">
                      {plan.title}
                    </h2>
                    <p className="text-sm font-medium text-gray-700 mt-0.5">
                      {client?.full_name || 'Client'}{' '}
                      <span className="text-xs font-mono text-gray-500">
                        ({client?.client_code || '—'})
                      </span>
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Lead: {therapist?.full_name || 'Assigned Clinician'} ·
                      Started {plan.start_date}
                      {plan.review_date ? ` · Review ${plan.review_date}` : ''}
                    </p>
                  </div>

                  {/* Visual Mastery Progress Bar */}
                  <div className="pt-2">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-gray-700 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-teal-600" />
                        Overall Goal Mastery
                      </span>
                      <span className="font-bold text-teal-700">
                        {avgProgress}% ({achievedGoals}/{totalGoals} achieved)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-full transition-all"
                        style={{ width: `${avgProgress}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xs text-gray-500 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    {totalGoals} measurable{' '}
                    {totalGoals === 1 ? 'goal' : 'goals'}
                  </span>

                  <Link
                    href={`/dashboard/ieps/${plan.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 text-xs font-semibold transition"
                  >
                    Open Plan &amp; Report
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function IepsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string
    new?: string
    error?: string
    clientId?: string
  }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading IEP plans...
        </div>
      }
    >
      <IepsDirectoryContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}