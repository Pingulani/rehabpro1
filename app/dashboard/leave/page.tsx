import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  AlertTriangle,
  BarChart3,
  CalendarOff,
  CheckCircle2,
  Clock,
  Plus,
  Users,
  XCircle,
} from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  cancelLeaveRequest,
  reviewLeaveRequest,
  submitLeaveRequest,
} from './actions'

export const instant = false

interface StaffLeaveProfile {
  id: string
  full_name: string
  role: string
  department: string | null
  annual_leave_allowance: number
  sick_leave_allowance: number
}

interface LeaveRequestRow {
  id: string
  staff_id: string
  leave_type: string
  start_date: string
  end_date: string
  days_count: number
  reason: string | null
  status: string
  reviewer_note: string | null
  created_at: string
}

interface ScheduledSessionRow {
  id: string
  therapist_id: string
  session_date: string
  start_time: string
  therapy_type: string
  clients:
    | { full_name: string; client_code: string }
    | { full_name: string; client_code: string }[]
    | null
}

const LEAVE_TYPES = [
  'Annual Leave',
  'Sick Leave',
  'Study / Conference Leave',
  'Maternity / Paternity Leave',
  'Compassionate Leave',
  'Unpaid Leave',
]

function LeaveStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.pending
      }`}
    >
      {status}
    </span>
  )
}

async function LeaveContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    status?: string
    error?: string
    success?: string
  }>
}) {
  await connection()
  const params = await searchParamsPromise
  const statusFilter = params.status || 'all'
  const errorMessage = params.error
  const successMessage = params.success

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const todayIso = new Date().toISOString().split('T')[0]
  const currentYear = todayIso.slice(0, 4)

  const { data: myProfile, error: profileError } = await supabase
    .from('profiles')
    .select(
      'organization_id, role, status, annual_leave_allowance, sick_leave_allowance'
    )
    .eq('id', user.id)
    .single()

  if (
    profileError ||
    !myProfile?.organization_id ||
    myProfile.status !== 'active'
  ) {
    redirect('/login')
  }

  const isAdmin = myProfile.role === 'centre_admin'
  let staffQuery = supabase
    .from('profiles')
    .select(
      'id, full_name, role, department, annual_leave_allowance, sick_leave_allowance'
    )
    .eq('organization_id', myProfile.organization_id)
    .eq('status', 'active')
    .order('full_name', { ascending: true })
  let leaveQuery = supabase
    .from('leave_requests')
    .select('*')
    .eq('organization_id', myProfile.organization_id)
    .order('created_at', { ascending: false })
  let sessionsQuery = supabase
    .from('therapy_sessions')
    .select(
      'id, therapist_id, session_date, start_time, therapy_type, clients(full_name, client_code)'
    )
    .eq('organization_id', myProfile.organization_id)
    .eq('status', 'scheduled')
    .order('session_date', { ascending: true })
    .order('start_time', { ascending: true })

  if (!isAdmin) {
    staffQuery = staffQuery.eq('id', user.id)
    leaveQuery = leaveQuery.eq('staff_id', user.id)
    sessionsQuery = sessionsQuery.eq('therapist_id', user.id)
  }

  const [
    { data: staffData, error: staffError },
    { data: leaveData, error: leaveError },
    { data: sessionsData, error: sessionsError },
  ] = await Promise.all([staffQuery, leaveQuery, sessionsQuery])
  if (staffError || leaveError || sessionsError) {
    throw new Error(
      `Could not load leave records: ${
        staffError?.message || leaveError?.message || sessionsError?.message
      }`
    )
  }

  const activeStaff = (staffData as StaffLeaveProfile[] | null) || []
  const allRequests = (leaveData as LeaveRequestRow[] | null) || []
  const currentYearRequests = allRequests.filter(
    (request) => request.start_date.slice(0, 4) === currentYear
  )
  const scheduledSessions =
    (sessionsData as ScheduledSessionRow[] | null) || []

  const staffMap = new Map<string, StaffLeaveProfile>()
  for (const member of activeStaff) {
    staffMap.set(member.id, member)
  }

  // Calculate used and remaining leave balances per staff member
  const staffBalances = activeStaff.map((member) => {
    const approvedForStaff = currentYearRequests.filter(
      (r) => r.staff_id === member.id && r.status === 'approved'
    )
    const annualUsed = approvedForStaff
      .filter((r) => r.leave_type === 'Annual Leave')
      .reduce((sum, r) => sum + Number(r.days_count || 0), 0)
    const sickUsed = approvedForStaff
      .filter((r) => r.leave_type === 'Sick Leave')
      .reduce((sum, r) => sum + Number(r.days_count || 0), 0)
    const otherUsed = approvedForStaff
      .filter(
        (r) => r.leave_type !== 'Annual Leave' && r.leave_type !== 'Sick Leave'
      )
      .reduce((sum, r) => sum + Number(r.days_count || 0), 0)

    const annualAllowance = Number(member.annual_leave_allowance ?? 21)
    const sickAllowance = Number(member.sick_leave_allowance ?? 14)

    return {
      ...member,
      annualAllowance,
      sickAllowance,
      annualUsed,
      sickUsed,
      otherUsed,
      annualRemaining: Math.max(0, annualAllowance - annualUsed),
      sickRemaining: Math.max(0, sickAllowance - sickUsed),
    }
  })

  const myBalance = staffBalances.find((b) => b.id === user.id)

  // Detect staffing conflicts: pending or approved leave overlapping scheduled therapy sessions
  const conflictsByRequestId = new Map<string, ScheduledSessionRow[]>()
  for (const req of allRequests) {
    if (req.status !== 'pending' && req.status !== 'approved') continue
    const overlapping = scheduledSessions.filter(
      (s) =>
        s.therapist_id === req.staff_id &&
        s.session_date >= req.start_date &&
        s.session_date <= req.end_date
    )
    if (overlapping.length > 0) {
      conflictsByRequestId.set(req.id, overlapping)
    }
  }

  const totalConflictsCount = Array.from(conflictsByRequestId.values()).reduce(
    (sum, list) => sum + list.length,
    0
  )

  const filteredRequests =
    statusFilter === 'all'
      ? allRequests
      : allRequests.filter((r) => r.status === statusFilter)

  // Centre-wide absence report breakdown (approved days by leave type)
  const absenceByType = LEAVE_TYPES.map((type) => {
    const days = currentYearRequests
      .filter((r) => r.status === 'approved' && r.leave_type === type)
      .reduce((sum, r) => sum + Number(r.days_count || 0), 0)
    return { type, days }
  }).filter((item) => item.days > 0)

  const totalApprovedDays = absenceByType.reduce(
    (sum, item) => sum + item.days,
    0
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Leave-Day &amp; Absence Tracking
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {isAdmin
              ? 'Monitor staff leave balances, approve time-off requests, and catch therapy schedule conflicts early.'
              : 'Track your leave balances and requests, and check for therapy schedule conflicts.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium bg-white border border-gray-200 px-3.5 py-2 rounded-lg text-gray-700">
          <CalendarOff className="w-4 h-4 text-teal-600" />
          <span>
            {isAdmin ? 'Pending Approvals:' : 'Your Pending Requests:'}{' '}
            <strong className="text-gray-900">
              {allRequests.filter((r) => r.status === 'pending').length}
            </strong>
          </span>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Your Annual Leave Balance · {currentYear}
          </p>
          <p className="text-2xl font-bold text-teal-700 mt-1">
            {myBalance ? myBalance.annualRemaining.toFixed(1) : '21.0'} days
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {myBalance ? myBalance.annualUsed.toFixed(1) : '0.0'} used of{' '}
            {myBalance ? myBalance.annualAllowance.toFixed(1) : '21.0'} days
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Your Sick Leave Balance · {currentYear}
          </p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {myBalance ? myBalance.sickRemaining.toFixed(1) : '14.0'} days
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {myBalance ? myBalance.sickUsed.toFixed(1) : '0.0'} used of{' '}
            {myBalance ? myBalance.sickAllowance.toFixed(1) : '14.0'} days
          </p>
        </div>

        <div
          className={`border rounded-xl p-4 shadow-sm ${
            totalConflictsCount > 0
              ? 'bg-amber-50/80 border-amber-300'
              : 'bg-white border-gray-200'
          }`}
        >
          <p className="text-xs font-semibold uppercase text-gray-600">
            Staffing Schedule Conflicts
          </p>
          <p
            className={`text-2xl font-bold mt-1 ${
              totalConflictsCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {totalConflictsCount}{' '}
            {totalConflictsCount === 1 ? 'session' : 'sessions'}
          </p>
          <p className="text-xs text-gray-600 mt-0.5">
            {totalConflictsCount > 0
              ? 'Scheduled sessions overlap requested leave'
              : 'Zero therapy schedule overlaps'}
          </p>
        </div>
      </div>

      {/* Automatic Staffing Conflict Alert Banner */}
      {totalConflictsCount > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                Staffing Conflict Alert: Therapy Sessions Overlap Requested
                Absence
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                The following active therapy sessions fall inside a pending or
                approved leave window. Reassign or reschedule these appointments
                in{' '}
                <Link
                  href="/dashboard/schedule"
                  className="font-semibold underline"
                >
                  Therapy Schedule
                </Link>
                .
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {Array.from(conflictsByRequestId.entries()).map(
              ([reqId, sessions]) => {
                const req = allRequests.find((r) => r.id === reqId)
                if (!req) return null
                const staffMember = staffMap.get(req.staff_id)

                return (
                  <div
                    key={reqId}
                    className="bg-white/90 border border-amber-200 rounded-lg p-3 text-xs space-y-1.5"
                  >
                    <p className="font-bold text-gray-900">
                      {staffMember?.full_name || 'Clinician'} · {req.leave_type}{' '}
                      ({req.start_date} to {req.end_date}) —{' '}
                      <span className="uppercase text-amber-700">
                        {req.status}
                      </span>
                    </p>
                    <ul className="space-y-1 text-gray-700 pl-3 border-l-2 border-amber-400">
                      {sessions.map((s) => {
                        const client = Array.isArray(s.clients)
                          ? s.clients[0]
                          : s.clients
                        return (
                          <li key={s.id}>
                            <strong>{s.session_date}</strong> at{' '}
                            {s.start_time.slice(0, 5)} —{' '}
                            {client?.full_name || 'Client'} (
                            {client?.client_code || '—'}) · {s.therapy_type}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              }
            )}
          </div>
        </div>
      )}

      {/* Main Grid: Left Request Form + Staff Balances | Right Approval Queue & Absence Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Submit Leave Request Form */}
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-600" />
              Request Leave / Record Absence
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-4">
              Dates are automatically cross-checked against scheduled client
              therapy sessions.
            </p>

            <form action={submitLeaveRequest} className="space-y-3.5">
              {isAdmin && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Staff Member
                  </label>
                  <select
                    name="staffId"
                    defaultValue={user.id}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {activeStaff.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.full_name} ({member.role.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Leave / Absence Category *
                </label>
                <select
                  name="leaveType"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {LEAVE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Start Date *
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
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    End Date *
                  </label>
                  <input
                    name="endDate"
                    type="date"
                    required
                    defaultValue={todayIso}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Total Working Days (0.5 for half-day) *
                </label>
                <input
                  name="daysCount"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="90"
                  required
                  defaultValue="1.0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Reason &amp; Caseload Handover Notes
                </label>
                <textarea
                  name="reason"
                  rows={2}
                  placeholder="Optional reason or colleague covering scheduled sessions..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
              >
                Submit Leave Request
              </button>
            </form>
          </div>

          {/* Centre Staff Leave Balances Table */}
          {isAdmin && (
            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-600" />
                Staff Leave Balances · {currentYear}
              </h3>

              <div className="divide-y divide-gray-100 text-xs">
                {staffBalances.map((b) => (
                  <div key={b.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900">
                        {b.full_name}
                      </span>
                      <span className="text-gray-500">
                        {b.department || 'Clinical'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-gray-600">
                      <span>
                        Annual:{' '}
                        <strong className="text-teal-700">
                          {b.annualRemaining.toFixed(1)}
                        </strong>
                        /{b.annualAllowance.toFixed(0)}d left
                      </span>
                      <span>
                        Sick:{' '}
                        <strong className="text-gray-900">
                          {b.sickRemaining.toFixed(1)}
                        </strong>
                        /{b.sickAllowance.toFixed(0)}d left
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Leave Requests Approval Queue & Absence Report */}
        <div className="lg:col-span-7 space-y-6">
          {/* Status Filter Tabs */}
          <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All (${allRequests.length})` },
              {
                id: 'pending',
                label: `Pending (${allRequests.filter((r) => r.status === 'pending').length})`,
              },
              {
                id: 'approved',
                label: `Approved (${allRequests.filter((r) => r.status === 'approved').length})`,
              },
              {
                id: 'rejected',
                label: `Rejected (${allRequests.filter((r) => r.status === 'rejected').length})`,
              },
            ].map((tab) => (
              <Link
                key={tab.id}
                href={
                  tab.id === 'all'
                    ? '/dashboard/leave'
                    : `/dashboard/leave?status=${tab.id}`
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

          {/* Requests Feed */}
          {filteredRequests.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
              <div className="w-11 h-11 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-3">
                <CalendarOff className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-gray-900">
                No leave requests in this view
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                Submit a leave request on the left to test approvals and
                schedule conflict detection.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => {
                const staffMember = staffMap.get(req.staff_id)
                const overlappingSessions =
                  conflictsByRequestId.get(req.id) || []

                return (
                  <div
                    key={req.id}
                    className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-gray-900 text-sm">
                            {staffMember?.full_name || 'Staff Member'}
                          </span>
                          <span className="text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full">
                            {req.leave_type}
                          </span>
                          <LeaveStatusBadge status={req.status} />
                          {overlappingSessions.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              {overlappingSessions.length} session{' '}
                              {overlappingSessions.length === 1
                                ? 'conflict'
                                : 'conflicts'}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-gray-600 mt-1.5 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-gray-400" />
                          <span>
                            {req.start_date} to {req.end_date} (
                            <strong>
                              {Number(req.days_count).toFixed(1)} days
                            </strong>
                            )
                          </span>
                        </p>
                      </div>

                      {req.status === 'pending' && req.staff_id === user.id && (
                        <form action={cancelLeaveRequest}>
                          <input
                            type="hidden"
                            name="requestId"
                            value={req.id}
                          />
                          <button
                            type="submit"
                            className="text-xs font-medium text-gray-500 hover:text-red-600 underline cursor-pointer"
                          >
                            Cancel Request
                          </button>
                        </form>
                      )}
                    </div>

                    {req.reason && (
                      <p className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100">
                        {req.reason}
                      </p>
                    )}

                    {req.reviewer_note && (
                      <p className="text-xs text-gray-600 italic">
                        Reviewer note: &ldquo;{req.reviewer_note}&rdquo;
                      </p>
                    )}

                    {/* Centre Admin Approval / Rejection Bar */}
                    {isAdmin && req.status === 'pending' && (
                      <form
                        action={reviewLeaveRequest}
                        className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row gap-2"
                      >
                        <input type="hidden" name="requestId" value={req.id} />
                        <input
                          name="reviewerNote"
                          type="text"
                          placeholder="Optional approval or handover note..."
                          className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            name="decision"
                            value="approved"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="submit"
                            name="decision"
                            value="rejected"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Centre Absence Summary Report */}
          {isAdmin && (
            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-teal-600" />
                  Approved Absence Summary Report
                </h3>
                <span className="text-xs font-semibold text-gray-600">
                  Total Approved: {totalApprovedDays.toFixed(1)} days
                </span>
              </div>

              {absenceByType.length === 0 ? (
                <p className="text-xs text-gray-500">
                  Approved leave requests will automatically populate this
                  absence summary report.
                </p>
              ) : (
                <div className="space-y-2.5 pt-1">
                  {absenceByType.map((item) => {
                    const pct =
                      totalApprovedDays > 0
                        ? Math.round((item.days / totalApprovedDays) * 100)
                        : 0
                    return (
                      <div key={item.type} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-800">
                            {item.type}
                          </span>
                          <span className="font-semibold text-gray-700">
                            {item.days.toFixed(1)} days ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function LeavePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string; success?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading leave balances &amp; absence tracking...
        </div>
      }
    >
      <LeaveContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}