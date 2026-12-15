import Link from 'next/link'
import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Plus,
  Target,
} from 'lucide-react'
import { createClient } from '../../../../utils/supabase/server'
import { PrintReportButton } from '../../../../components/PrintReportButton'
import {
  addIepGoal,
  updateIepGoalProgress,
  updateIepStatus,
} from '../actions'

export const instant = false

interface GoalRow {
  id: string
  domain: string
  goal_description: string
  baseline_level: string | null
  target_criteria: string | null
  target_date: string | null
  progress_percent: number
  status: string
  latest_progress_note: string | null
}

interface ProgressUpdateRow {
  id: string
  goal_id: string
  progress_percent: number
  status: string
  note: string | null
  created_at: string
  profiles: { full_name: string } | { full_name: string }[] | null
}

function GoalStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    not_started: 'bg-gray-100 text-gray-600 border-gray-200',
    in_progress: 'bg-teal-50 text-teal-700 border-teal-200',
    achieved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    revised: 'bg-amber-50 text-amber-700 border-amber-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.in_progress
      }`}
    >
      {status.replace('_', ' ')}
    </span>
  )
}

async function IepDetailContent({
  paramsPromise,
  searchParamsPromise,
}: {
  paramsPromise: Promise<{ id: string }>
  searchParamsPromise: Promise<{ error?: string }>
}) {
  await connection()
  const { id } = await paramsPromise
  const { error: errorMessage } = await searchParamsPromise

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const [{ data: iep }, { data: goalsData }] = await Promise.all([
    supabase
      .from('client_ieps')
      .select(
        '*, clients(id, full_name, client_code, primary_diagnosis, therapy_category, guardian_name), profiles!client_ieps_lead_therapist_id_fkey(full_name), organizations(name)'
      )
      .eq('id', id)
      .single(),
    supabase
      .from('iep_goals')
      .select('*')
      .eq('iep_id', id)
      .order('created_at', { ascending: true }),
  ])

  if (!iep) {
    notFound()
  }

  const goals = (goalsData as GoalRow[] | null) || []
  const { data: progressData } = goals.length
    ? await supabase
        .from('iep_goal_progress_updates')
        .select(
          'id, goal_id, progress_percent, status, note, created_at, profiles!iep_goal_progress_updates_recorded_by_fkey(full_name)'
        )
        .in(
          'goal_id',
          goals.map((goal) => goal.id)
        )
        .order('created_at', { ascending: false })
    : { data: [] }
  const progressUpdates = (progressData as ProgressUpdateRow[] | null) || []
  const updatesByGoal = new Map<string, ProgressUpdateRow[]>()
  for (const update of progressUpdates) {
    const updates = updatesByGoal.get(update.goal_id) || []
    updates.push(update)
    updatesByGoal.set(update.goal_id, updates)
  }
  const client = Array.isArray(iep.clients) ? iep.clients[0] : iep.clients
  const therapist = Array.isArray(iep.profiles) ? iep.profiles[0] : iep.profiles
  const org = Array.isArray(iep.organizations)
    ? iep.organizations[0]
    : iep.organizations

  const totalGoals = goals.length
  const achievedCount = goals.filter(
    (g) => g.status === 'achieved' || g.progress_percent === 100
  ).length
  const overallProgress =
    totalGoals > 0
      ? Math.round(
          goals.reduce((sum, g) => sum + g.progress_percent, 0) / totalGoals
        )
      : 0

  return (
    <div className="space-y-6">
      {/* Hide workspace sidebar & top header when printing / exporting PDF */}
      <style>{`
        @media print {
          aside, header {
            display: none !important;
          }
          body {
            background: white !important;
          }
        }
      `}</style>

      {/* Top Action Bar */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/ieps"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-teal-700 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All IEPs
        </Link>

        <div className="flex items-center gap-2.5">
          <PrintReportButton />

          <form action={updateIepStatus} className="flex items-center gap-1.5">
            <input type="hidden" name="iepId" value={iep.id} />
            <select
              name="status"
              defaultValue={iep.status}
              className="px-3 py-2 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              Update Status
            </button>
          </form>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Printable Progress Report Header Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-gray-100 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              {org?.name || 'RehabPro Clinical Centre'} · Client IEP Progress
              Report
            </p>
            <h1 className="text-2xl font-bold text-gray-900 mt-1">
              {iep.title}
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              Template: <span className="font-medium">{iep.template_name}</span>{' '}
              · Start Date: {iep.start_date}
              {iep.review_date ? ` · Next Review: ${iep.review_date}` : ''}
            </p>
          </div>

          <div className="text-left md:text-right text-xs text-gray-600 space-y-0.5">
            <p className="font-bold text-sm text-gray-900">
              {client?.full_name || 'Client'}{' '}
              <span className="font-mono font-normal text-gray-500">
                ({client?.client_code})
              </span>
            </p>
            <p>Program: {client?.therapy_category || 'Rehabilitation'}</p>
            <p>Lead Clinician: {therapist?.full_name || 'Assigned Staff'}</p>
          </div>
        </div>

        {/* Visual Progress Summary & Domain Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                <Target className="w-4 h-4" />
                Overall Plan Mastery
              </span>
              <span className="text-2xl font-bold text-teal-700">
                {overallProgress}%
              </span>
            </div>

            <div className="w-full h-3 bg-white rounded-full overflow-hidden border border-teal-200">
              <div
                className="h-full bg-teal-600 rounded-full transition-all"
                style={{ width: `${overallProgress}%` }}
              />
            </div>

            <p className="text-xs text-teal-800 flex items-center justify-between">
              <span>
                {achievedCount} of {totalGoals} goals achieved
              </span>
              <span className="capitalize font-semibold">
                Status: {iep.status}
              </span>
            </p>
          </div>

          {/* Domain Visual Progress Chart */}
          <div className="lg:col-span-7 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-teal-600" />
              Progress Breakdown by Goal Domain
            </p>
            {goals.length === 0 ? (
              <p className="text-xs text-gray-500">
                Add measurable goals below to generate domain progress bars.
              </p>
            ) : (
              goals.map((g) => (
                <div key={g.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-800 truncate pr-3">
                      {g.domain}
                    </span>
                    <span className="font-semibold text-gray-700 shrink-0">
                      {g.progress_percent}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        g.progress_percent === 100
                          ? 'bg-emerald-600'
                          : 'bg-teal-600'
                      }`}
                      style={{ width: `${g.progress_percent}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {iep.summary_notes && (
          <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-700">
            <span className="font-semibold text-gray-900">Plan Focus: </span>
            {iep.summary_notes}
          </div>
        )}
      </div>

      {/* Main Content: Left Add Goal Form (hidden when printing) | Right Measurable Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="print:hidden lg:col-span-4 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-teal-600" />
            Add Measurable Goal
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">
            Define a new rehabilitation or educational milestone.
          </p>

          <form action={addIepGoal} className="space-y-3.5">
            <input type="hidden" name="iepId" value={iep.id} />

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Clinical / Educational Domain *
              </label>
              <input
                name="domain"
                type="text"
                required
                placeholder="e.g. Gross Motor, Expressive Speech, ADLs"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Measurable Goal Statement *
              </label>
              <textarea
                name="goalDescription"
                rows={3}
                required
                placeholder="Describe the specific observable skill the client will achieve..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Baseline Performance
              </label>
              <input
                name="baselineLevel"
                type="text"
                placeholder="e.g. Completes 2/10 trials with physical cues"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Mastery / Target Criteria
              </label>
              <input
                name="targetCriteria"
                type="text"
                placeholder="e.g. 8/10 trials independently across 3 sessions"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Target Milestone Date
              </label>
              <input
                name="targetDate"
                type="date"
                defaultValue={iep.review_date || ''}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
            >
              Add Goal to IEP
            </button>
          </form>
        </div>

        {/* Right: Measurable Goals & Live Progress Updaters */}
        <div className="lg:col-span-8 print:col-span-12 space-y-4">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-teal-600" />
            Measurable IEP Goals ({goals.length})
          </h2>

          {goals.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
              No goals added to this IEP yet. Use the form on the left to add
              your first measurable goal.
            </div>
          ) : (
            goals.map((goal, idx) => (
              <div
                key={goal.id}
                className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full">
                      Goal {idx + 1} · {goal.domain}
                    </span>
                    <p className="text-base font-bold text-gray-900 mt-2">
                      {goal.goal_description}
                    </p>
                  </div>
                  <GoalStatusBadge status={goal.status} />
                </div>

                {/* Baseline vs Target Criteria */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
                    <p className="font-semibold text-gray-500 uppercase">
                      Baseline
                    </p>
                    <p className="text-gray-800 mt-0.5">
                      {goal.baseline_level || 'Not specified'}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
                    <p className="font-semibold text-gray-500 uppercase">
                      Target Criteria
                    </p>
                    <p className="text-gray-800 mt-0.5">
                      {goal.target_criteria || 'Not specified'}
                    </p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-gray-600">
                      Current Mastery Progress
                    </span>
                    <span className="font-bold text-teal-700">
                      {goal.progress_percent}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        goal.progress_percent === 100
                          ? 'bg-emerald-600'
                          : 'bg-teal-600'
                      }`}
                      style={{ width: `${goal.progress_percent}%` }}
                    />
                  </div>
                </div>

                {goal.latest_progress_note && (
                  <p className="text-xs text-gray-700 bg-emerald-50/50 border border-emerald-100 p-2.5 rounded-lg">
                    <span className="font-semibold text-gray-900">
                      Latest Clinical Note:{' '}
                    </span>
                    {goal.latest_progress_note}
                  </p>
                )}

                  {(updatesByGoal.get(goal.id) || []).length > 0 && (
                    <div className="space-y-2 border-t border-gray-100 pt-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Progress history
                      </h3>
                      {(updatesByGoal.get(goal.id) || []).slice(0, 5).map((update) => {
                        const author = Array.isArray(update.profiles)
                          ? update.profiles[0]
                          : update.profiles
                        return (
                          <div
                            key={update.id}
                            className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700"
                          >
                            <div className="flex flex-wrap justify-between gap-2">
                              <span className="font-semibold">
                                {update.progress_percent}% ·{' '}
                                {update.status.replace('_', ' ')}
                              </span>
                              <span className="text-gray-500">
                                {new Date(update.created_at).toLocaleString()}
                                {author?.full_name ? ` · ${author.full_name}` : ''}
                              </span>
                            </div>
                            {update.note && <p className="mt-1">{update.note}</p>}
                          </div>
                        )
                      })}
                    </div>
                  )}

                {/* Interactive Progress Update Form (Hidden when printing) */}
                <form
                  action={updateIepGoalProgress}
                  className="print:hidden pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <input type="hidden" name="goalId" value={goal.id} />
                  <input type="hidden" name="iepId" value={iep.id} />

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                      Progress (%)
                    </label>
                    <input
                      name="progressPercent"
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      defaultValue={goal.progress_percent}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                      Goal Status
                    </label>
                    <select
                      name="status"
                      defaultValue={goal.status}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="achieved">Achieved (100%)</option>
                      <option value="revised">Revised</option>
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                      Progress Note
                    </label>
                    <input
                      name="latestProgressNote"
                      type="text"
                      defaultValue={goal.latest_progress_note || ''}
                      placeholder="Session observation..."
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full py-1.5 px-3 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default function IepDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading IEP plan &amp; progress report...
        </div>
      }
    >
      <IepDetailContent
        paramsPromise={params}
        searchParamsPromise={searchParams}
      />
    </Suspense>
  )
}