import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  BellRing,
  Calendar,
  Clock,
  MapPin,
  Plus,
  UserCheck,
  Users,
} from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import { createTherapySession, updateSessionStatus } from './actions'

export const instant = false

interface ClientOption {
  id: string
  client_code: string
  full_name: string
  therapy_category: string
}

interface TherapistOption {
  id: string
  full_name: string
  role: string
}

interface SessionRow {
  id: string
  session_date: string
  start_time: string
  duration_minutes: number
  therapy_type: string
  room_location: string | null
  status: string
  follow_up_due_date: string | null
  session_notes: string | null
  clients:
    | { id: string; full_name: string; client_code: string }
    | { id: string; full_name: string; client_code: string }[]
    | null
  profiles:
    | { id: string; full_name: string }
    | { id: string; full_name: string }[]
    | null
}

const THERAPY_TYPES = [
  'Physical Therapy',
  'Occupational Therapy',
  'Speech & Language Therapy',
  'Behavioral & Developmental',
  'Neuro-Rehabilitation',
]

function SessionStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    scheduled: 'bg-teal-50 text-teal-700 border-teal-200',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
    no_show: 'bg-amber-50 text-amber-700 border-amber-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.scheduled
      }`}
    >
      {status.replace('_', ' ')}
    </span>
  )
}

function formatTime(rawTime: string) {
  return rawTime ? rawTime.slice(0, 5) : ''
}

async function ScheduleContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    status?: string
    error?: string
    clientId?: string
  }>
}) {
  await connection()
  const params = await searchParamsPromise
  const statusFilter = params.status || 'all'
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

  const [{ data: clientsData }, { data: staffData }, { data: sessionsData }] =
    await Promise.all([
      supabase
        .from('clients')
        .select('id, client_code, full_name, therapy_category')
        .neq('status', 'discharged')
        .order('full_name', { ascending: true }),
      supabase
        .from('profiles')
        .select('id, full_name, role')
        .eq('status', 'active')
        .order('full_name', { ascending: true }),
      supabase
        .from('therapy_sessions')
        .select(
          'id, session_date, start_time, duration_minutes, therapy_type, room_location, status, follow_up_due_date, session_notes, clients(id, full_name, client_code), profiles!therapy_sessions_therapist_id_fkey(id, full_name)'
        )
        .order('session_date', { ascending: true })
        .order('start_time', { ascending: true }),
    ])

  const clients = (clientsData as ClientOption[] | null) || []
  const clientSelection = clients.some(
    (client) => client.id === preselectedClientId
  )
    ? preselectedClientId
    : ''
  const staff = (staffData as TherapistOption[] | null) || []
  const allSessions = (sessionsData as SessionRow[] | null) || []

  const filteredSessions =
    statusFilter === 'all'
      ? allSessions
      : allSessions.filter((s) => s.status === statusFilter)

  // Clinician workload summary (scheduled sessions count)
  const workloadMap = new Map<string, { name: string; count: number }>()
  for (const member of staff) {
    workloadMap.set(member.id, { name: member.full_name, count: 0 })
  }
  for (const session of allSessions) {
    if (session.status !== 'scheduled') continue
    const therapist = Array.isArray(session.profiles)
      ? session.profiles[0]
      : session.profiles
    if (therapist && workloadMap.has(therapist.id)) {
      const entry = workloadMap.get(therapist.id)!
      entry.count += 1
    }
  }
  const workloadList = Array.from(workloadMap.values())

  // Upcoming or overdue follow-up reminders
  const followUpReminders = allSessions
    .filter((s) => Boolean(s.follow_up_due_date))
    .sort((a, b) =>
      (a.follow_up_due_date || '').localeCompare(b.follow_up_due_date || '')
    )
    .slice(0, 5)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Therapist Work Scheduling
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Book therapy sessions, monitor clinician workload, and track
            follow-up reminders.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium bg-white border border-gray-200 px-3.5 py-2 rounded-lg text-gray-700">
          <Calendar className="w-4 h-4 text-teal-600" />
          <span>Today: {todayIso}</span>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Main Grid: Left Booking Form + Workload/Reminders | Right Session Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Book Therapy Session Card */}
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-600" />
              Book Therapy Session
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-4">
              Assign a client and clinician to a therapy time slot.
            </p>

            {clients.length === 0 ? (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-2">
                <p className="font-semibold">No active clients available</p>
                <p>
                  Register at least one active client before booking a therapy
                  session.
                </p>
                <Link
                  href="/dashboard/clients?new=1"
                  className="inline-block font-semibold text-teal-700 underline"
                >
                  + Register a Client first
                </Link>
              </div>
            ) : (
              <form action={createTherapySession} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Client *
                  </label>
                  <select
                    name="clientId"
                    required
                    defaultValue={clientSelection}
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
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Assigned Clinician *
                  </label>
                  <select
                    name="therapistId"
                    required
                    defaultValue={user.id}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {staff.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.full_name} ({member.role.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                      Session Date *
                    </label>
                    <input
                      name="sessionDate"
                      type="date"
                      required
                      defaultValue={todayIso}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                      Start Time *
                    </label>
                    <input
                      name="startTime"
                      type="time"
                      required
                      defaultValue="09:00"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                      Therapy Type
                    </label>
                    <select
                      name="therapyType"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {THERAPY_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                      Duration (Mins)
                    </label>
                    <select
                      name="durationMinutes"
                      defaultValue="45"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="30">30 mins</option>
                      <option value="45">45 mins</option>
                      <option value="60">60 mins</option>
                      <option value="90">90 mins</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                      Therapy Room
                    </label>
                    <input
                      name="roomLocation"
                      type="text"
                      placeholder="e.g. Gym Room A"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                      Follow-Up Due
                    </label>
                    <input
                      name="followUpDueDate"
                      type="date"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Session Focus / Preparation Notes
                  </label>
                  <textarea
                    name="sessionNotes"
                    rows={2}
                    placeholder="Gait training, range-of-motion exercises, or assessment follow-up..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
                >
                  Schedule Session
                </button>
              </form>
            )}
          </div>

          {/* Clinician Workload Visibility */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-600" />
              Clinician Active Workload
            </h3>
            <div className="mt-3 space-y-2.5">
              {workloadList.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between text-sm p-2.5 rounded-lg bg-gray-50 border border-gray-100"
                >
                  <span className="font-medium text-gray-800">{item.name}</span>
                  <span className="text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full">
                    {item.count} scheduled
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Schedule List & Follow-Up Reminders */}
        <div className="lg:col-span-7 space-y-6">
          {/* Status Filter Tabs */}
          <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All (${allSessions.length})` },
              {
                id: 'scheduled',
                label: `Scheduled (${allSessions.filter((s) => s.status === 'scheduled').length})`,
              },
              {
                id: 'completed',
                label: `Completed (${allSessions.filter((s) => s.status === 'completed').length})`,
              },
              {
                id: 'cancelled',
                label: `Cancelled (${allSessions.filter((s) => s.status === 'cancelled').length})`,
              },
              {
                id: 'no_show',
                label: `No-Show (${allSessions.filter((s) => s.status === 'no_show').length})`,
              },
            ].map((tab) => (
              <Link
                key={tab.id}
                href={
                  tab.id === 'all'
                    ? '/dashboard/schedule'
                    : `/dashboard/schedule?status=${tab.id}`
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

          {/* Sessions Feed */}
          {filteredSessions.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
              <div className="w-11 h-11 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-3">
                <UserCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-gray-900">
                No therapy sessions in this view
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                Use the booking card on the left to schedule a client session.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSessions.map((session) => {
                const client = Array.isArray(session.clients)
                  ? session.clients[0]
                  : session.clients
                const therapist = Array.isArray(session.profiles)
                  ? session.profiles[0]
                  : session.profiles

                return (
                  <div
                    key={session.id}
                    className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold bg-gray-100 text-gray-800 px-2.5 py-0.5 rounded-md">
                            {session.session_date}
                          </span>
                          <span className="text-xs font-medium text-teal-700 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {formatTime(session.start_time)} (
                            {session.duration_minutes}m)
                          </span>
                          <SessionStatusBadge status={session.status} />
                        </div>

                        <h3 className="text-base font-bold text-gray-900 mt-2">
                          {client ? (
                            <Link
                              href={`/dashboard/clients/${client.id}`}
                              className="hover:text-teal-700 transition"
                            >
                              {client.full_name}{' '}
                              <span className="text-xs font-mono font-normal text-gray-500">
                                ({client.client_code})
                              </span>
                            </Link>
                          ) : (
                            'Client Record'
                          )}
                        </h3>

                        <p className="text-xs text-gray-600 mt-0.5">
                          {session.therapy_type} · Clinician:{' '}
                          <span className="font-medium text-gray-800">
                            {therapist?.full_name || 'Assigned Staff'}
                          </span>
                          {session.room_location && (
                            <span className="inline-flex items-center gap-1 ml-2 text-gray-500">
                              <MapPin className="w-3 h-3" />
                              {session.room_location}
                            </span>
                          )}
                        </p>
                      </div>

                      {/* Quick Attendance Status Switcher */}
                      <form
                        action={updateSessionStatus}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="hidden"
                          name="sessionId"
                          value={session.id}
                        />
                        <select
                          name="status"
                          defaultValue={session.status}
                          className="px-2.5 py-1 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                        >
                          <option value="scheduled">Scheduled</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                          <option value="no_show">No-Show</option>
                        </select>
                        <button
                          type="submit"
                          className="px-2.5 py-1 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          Update
                        </button>
                      </form>
                    </div>

                    {session.session_notes && (
                      <p className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100">
                        {session.session_notes}
                      </p>
                    )}

                    {session.follow_up_due_date && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-700 font-medium pt-1">
                        <BellRing className="w-3.5 h-3.5" />
                        <span>
                          Follow-up / re-assessment due:{' '}
                          {session.follow_up_due_date}
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Follow-Up & Re-Assessment Reminders Panel */}
          {followUpReminders.length > 0 && (
            <div className="bg-white border border-amber-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <BellRing className="w-4 h-4 text-amber-600" />
                Upcoming Follow-Up &amp; Assessment Reminders
              </h3>
              <div className="mt-3 divide-y divide-gray-100 text-xs">
                {followUpReminders.map((rem) => {
                  const client = Array.isArray(rem.clients)
                    ? rem.clients[0]
                    : rem.clients
                  const isOverdue =
                    (rem.follow_up_due_date || '') < todayIso

                  return (
                    <div
                      key={rem.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold text-gray-900">
                          {client?.full_name || 'Client'}
                        </span>{' '}
                        <span className="text-gray-500">
                          ({rem.therapy_type})
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          isOverdue
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        Due {rem.follow_up_due_date}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string
    error?: string
    clientId?: string
  }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading therapy schedule...
        </div>
      }
    >
      <ScheduleContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}