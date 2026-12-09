import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { CalendarDays, Users } from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import { createCentreEvent, updateCentreEvent } from './actions'

export const instant = false

interface CentreStaffOption {
  id: string
  full_name: string
}

interface CentreEventRow {
  id: string
  title: string
  event_type: string
  description: string | null
  starts_at: string
  ends_at: string
  venue: string | null
  coordinator_id: string
  budget_amount: number
  actual_amount: number | null
  currency_code: string
  attendance_count: number | null
  status: string
  outcome_notes: string | null
}

interface EventParticipantRow {
  event_id: string
  staff_id: string
}

const EVENT_TYPES = [
  'Meeting',
  'Workshop',
  'Training',
  'Rehabilitation Activity',
  'Outreach',
  'Other',
]

async function EventsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ error?: string; success?: string }>
}) {
  await connection()
  const params = await searchParamsPromise
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (profileError || !profile?.organization_id || profile.status !== 'active') {
    redirect('/login')
  }

  const [
    { data: eventData, error: eventError },
    { data: staffData, error: staffError },
    { data: participantData, error: participantError },
  ] = await Promise.all([
    supabase
      .from('centre_events')
      .select(
        'id, title, event_type, description, starts_at, ends_at, venue, coordinator_id, budget_amount, actual_amount, currency_code, attendance_count, status, outcome_notes'
      )
      .order('starts_at', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('organization_id', profile.organization_id)
      .eq('status', 'active')
      .order('full_name', { ascending: true }),
    supabase
      .from('centre_event_participants')
      .select('event_id, staff_id')
      .eq('organization_id', profile.organization_id),
  ])

  if (eventError || staffError || participantError) {
    throw new Error(
      `Could not load events: ${
        eventError?.message ||
        staffError?.message ||
        participantError?.message
      }`
    )
  }

  const isAdmin = profile.role === 'centre_admin'
  const events = (eventData as CentreEventRow[] | null) || []
  const staff = (staffData as CentreStaffOption[] | null) || []
  const participants = (participantData as EventParticipantRow[] | null) || []
  const staffById = new Map(staff.map((member) => [member.id, member.full_name]))
  const participantsByEvent = new Map<string, string[]>()
  for (const participant of participants) {
    const names = participantsByEvent.get(participant.event_id) || []
    const name = staffById.get(participant.staff_id)
    if (name) names.push(name)
    participantsByEvent.set(participant.event_id, names)
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="flex items-center gap-2 text-sm font-semibold text-teal-700">
          <CalendarDays className="h-4 w-4" />
          Centre operations
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">
          Events &amp; Meetings
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Plan centre activities, assign staff, manage budgets, and record
          attendance and outcomes.
        </p>
      </header>

      {params.error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {params.error}
        </div>
      )}
      {params.success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {params.success}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {isAdmin && (
          <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-5">
            <h2 className="text-base font-bold text-gray-900">
              Schedule an Event
            </h2>
            <form action={createCentreEvent} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-gray-600">
                Event name *
                <input
                  name="title"
                  required
                  maxLength={160}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                  placeholder="e.g. Community Mobility Workshop"
                />
              </label>
              <label className="block text-xs font-semibold text-gray-600">
                Type *
                <select
                  name="eventType"
                  required
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900"
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-gray-600">
                  Starts *
                  <input
                    name="startsAt"
                    type="datetime-local"
                    required
                    className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-2 text-xs font-normal text-gray-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-gray-600">
                  Ends *
                  <input
                    name="endsAt"
                    type="datetime-local"
                    required
                    className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-2 text-xs font-normal text-gray-900"
                  />
                </label>
              </div>
              <label className="block text-xs font-semibold text-gray-600">
                Venue
                <input
                  name="venue"
                  maxLength={200}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                  placeholder="Location or meeting link"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-gray-600">
                  Coordinator *
                  <select
                    name="coordinatorId"
                    required
                    defaultValue={user.id}
                    className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900"
                  >
                    {staff.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.full_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-gray-600">
                  Budget
                  <input
                    name="budgetAmount"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue="0"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                  />
                </label>
              </div>
              <label className="block text-xs font-semibold text-gray-600">
                Currency
                <select
                  name="currencyCode"
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900"
                >
                  <option value="MWK">MWK</option>
                  <option value="USD">USD</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-gray-600">
                Participating staff
                <select
                  name="participantIds"
                  multiple
                  size={4}
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900"
                >
                  {staff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block font-normal text-gray-500">
                  Use Ctrl/Cmd to select more than one person. The coordinator
                  is included automatically.
                </span>
              </label>
              <label className="block text-xs font-semibold text-gray-600">
                Description and resource needs
                <textarea
                  name="description"
                  maxLength={3000}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                />
              </label>
              <button className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
                Schedule Event
              </button>
            </form>
          </section>
        )}

        <section className={`space-y-3 ${isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          <h2 className="text-lg font-bold text-gray-900">
            Event calendar &amp; history ({events.length})
          </h2>
          {events.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
              No events have been scheduled.
            </div>
          ) : (
            events.map((event) => (
              <article
                key={event.id}
                className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-gray-900">
                      {event.title}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {event.event_type} ·{' '}
                      {new Date(event.starts_at).toLocaleString()} –{' '}
                      {new Date(event.ends_at).toLocaleTimeString()}
                    </p>
                  </div>
                  <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold capitalize text-gray-700">
                    {event.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-600">
                  <span>Venue: {event.venue || 'Not specified'}</span>
                  <span>
                    Coordinator: {staffById.get(event.coordinator_id) || 'Staff'}
                  </span>
                  <span>
                    Budget: {event.currency_code}{' '}
                    {Number(event.budget_amount).toLocaleString()}
                  </span>
                  {event.actual_amount !== null && (
                    <span>
                      Actual: {event.currency_code}{' '}
                      {Number(event.actual_amount).toLocaleString()}
                    </span>
                  )}
                  {event.attendance_count !== null && (
                    <span>Attendance: {event.attendance_count}</span>
                  )}
                </div>
                {event.description && (
                  <p className="whitespace-pre-wrap text-sm text-gray-700">
                    {event.description}
                  </p>
                )}
                {event.outcome_notes && (
                  <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-700">
                    Event report: {event.outcome_notes}
                  </p>
                )}
                <p className="flex items-start gap-1.5 text-xs text-gray-600">
                  <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {participantsByEvent.get(event.id)?.join(', ') ||
                    'No participants listed'}
                </p>

                {isAdmin && event.status === 'scheduled' && (
                  <div className="grid gap-3 border-t border-gray-100 pt-3">
                    <form
                      action={updateCentreEvent}
                      className="grid gap-2 sm:grid-cols-2"
                    >
                      <input type="hidden" name="eventId" value={event.id} />
                      <input type="hidden" name="status" value="completed" />
                      <input
                        name="actualAmount"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Actual expenditure"
                        className="rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      />
                      <input
                        name="attendanceCount"
                        type="number"
                        min="0"
                        step="1"
                        placeholder="Attendance count"
                        className="rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      />
                      <textarea
                        name="outcomeNotes"
                        maxLength={3000}
                        rows={2}
                        placeholder="Event report, outcome, and follow-up"
                        className="rounded-lg border border-gray-300 px-3 py-2 text-xs sm:col-span-2"
                      />
                      <button className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 sm:col-span-2">
                        Record Completion
                      </button>
                    </form>
                    <form action={updateCentreEvent}>
                      <input type="hidden" name="eventId" value={event.id} />
                      <input type="hidden" name="status" value="cancelled" />
                      <button className="text-xs font-semibold text-red-700 underline">
                        Cancel Event
                      </button>
                    </form>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </div>
    </div>
  )
}

export default function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">
          Loading events...
        </div>
      }
    >
      <EventsContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}
