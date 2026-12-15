import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  Plus,
  ShieldAlert,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import { PasswordInput } from '../../../components/PasswordInput'
import {
  addStaffCertification,
  completeActivityLog,
  createStaffAccount,
  logStaffActivity,
  offboardStaffMember,
  reactivateStaffMember,
  revokeStaffInvitation,
} from './actions'

export const instant = false

interface StaffProfile {
  id: string
  full_name: string
  role: string
  status: string
  job_title: string | null
  department: string | null
  employment_type: string | null
  phone: string | null
  hire_date: string | null
  offboarded_date: string | null
}

interface InvitationRow {
  id: string
  email: string
  full_name: string
  role: string
  job_title: string
  department: string
  employment_type: string
  hire_date: string | null
  status: string
}

interface CertificationRow {
  id: string
  staff_id: string
  credential_type: string
  title: string
  reference_number: string | null
  issue_date: string | null
  expiry_date: string | null
  status: string
}

interface ActivityLogRow {
  id: string
  staff_id: string
  log_date: string
  activity_category: string
  task_summary: string
  hours_worked: number
  status: string
}

async function StaffDirectoryContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ error?: string; success?: string }>
}) {
  await connection()
  const params = await searchParamsPromise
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

  const [
    { data: myProfile },
    { data: staffData },
    { data: invitesData },
    { data: certsData },
    { data: logsData },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('role, organizations(subscription_plan, max_users)')
      .eq('id', user.id)
      .single(),
    supabase
      .from('profiles')
      .select(
        'id, full_name, role, status, job_title, department, employment_type, phone, hire_date, offboarded_date'
      )
      .order('status', { ascending: true })
      .order('full_name', { ascending: true }),
    supabase
      .from('staff_invitations')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false }),
    supabase
      .from('staff_certifications')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('staff_activity_logs')
      .select('*')
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  const isAdmin = myProfile?.role === 'centre_admin'
  const org = Array.isArray(myProfile?.organizations)
    ? myProfile?.organizations[0]
    : myProfile?.organizations
  const maxUsers = org?.max_users ?? 5

  const staffList = (staffData as StaffProfile[] | null) || []
  const pendingInvites = (invitesData as InvitationRow[] | null) || []
  const certifications = (certsData as CertificationRow[] | null) || []
  const activityLogs = (logsData as ActivityLogRow[] | null) || []

  const activeStaff = staffList.filter((s) => s.status === 'active')
  const staffNameMap = new Map<string, string>()
  for (const s of staffList) {
    staffNameMap.set(s.id, s.full_name)
  }

  const totalHoursLogged = activityLogs.reduce(
    (sum, item) => sum + Number(item.hours_worked || 0),
    0
  )

  return (
    <div className="space-y-6">
      {/* Header & Plan Seat Counter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Staff Directory &amp; Activity Tracking
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Employee profiles, onboarding/offboarding access control,
            certifications, and live working-hour logs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-white border border-gray-200 rounded-lg px-3.5 py-2 text-xs">
            <span className="text-gray-500">Active Seats: </span>
            <span className="font-bold text-teal-700">
              {activeStaff.length + pendingInvites.length} / {maxUsers}
            </span>
            <span className="text-gray-400 ml-1 capitalize">
              ({org?.subscription_plan || 'basic'})
            </span>
          </div>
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

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-gray-500">
              Active Team Members
            </p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {activeStaff.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-gray-500">
              Contracts &amp; Credentials
            </p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {certifications.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-gray-500">
              Recent Logged Hours
            </p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {totalHoursLogged.toFixed(1)} hrs
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Section 1: Staff Directory & Onboarding */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Create Staff Account (Centre Admin) */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-teal-600" />
            Create Staff Account
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">
            Create a centre account with a temporary password. Share it
            securely; the staff member must choose a new password at first sign-in.
          </p>

          {!isAdmin ? (
            <div className="p-4 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-600">
              Only Centre Admins can create or offboard staff accounts.
            </div>
          ) : (
            <form action={createStaffAccount} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Full Name *
                </label>
                <input
                  name="fullName"
                  type="text"
                  required
                  placeholder="e.g. Tawonga Mhango"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Work Email Address *
                </label>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="tawonga@mzuzurehab.org"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    System Role
                  </label>
                  <select
                    name="role"
                    defaultValue="therapist"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="therapist">Therapist</option>
                    <option value="receptionist">Receptionist</option>
                    <option value="finance">Finance</option>
                    <option value="hr">HR</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Contract Type
                  </label>
                  <select
                    name="employmentType"
                    defaultValue="Full-Time"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="Full-Time">Full-Time</option>
                    <option value="Part-Time">Part-Time</option>
                    <option value="Contract">Contract</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="temporaryPassword"
                  className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1"
                >
                  Temporary Password *
                </label>
                <PasswordInput
                  id="temporaryPassword"
                  name="temporaryPassword"
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Job Title
                  </label>
                  <input
                    name="jobTitle"
                    type="text"
                    placeholder="e.g. Physiotherapist"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Department
                  </label>
                  <input
                    name="department"
                    type="text"
                    defaultValue="Clinical Services"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Phone Number
                  </label>
                  <input
                    name="phone"
                    type="text"
                    placeholder="+265 999 000 000"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Hire Date
                  </label>
                  <input
                    name="hireDate"
                    type="date"
                    defaultValue={todayIso}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
              >
                Create Staff Account
              </button>
            </form>
          )}
        </div>

        {/* Right: Staff Roster & Pending Onboarding Invitations */}
        <div className="lg:col-span-7 space-y-5">
          {/* Active & Offboarded Staff Directory */}
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-teal-600" />
                Centre Staff Roster ({staffList.length})
              </h2>
            </div>

            <div className="divide-y divide-gray-100">
              {staffList.map((member) => {
                const isOffboarded = member.status === 'offboarded'
                return (
                  <div
                    key={member.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-gray-900 text-sm">
                          {member.full_name}
                        </p>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border capitalize ${
                            isOffboarded
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {member.status}
                        </span>
                        <span className="text-[11px] font-medium bg-gray-100 text-gray-600 px-2 py-0.5 rounded capitalize">
                          {member.role.replace('_', ' ')}
                        </span>
                      </div>

                      <p className="text-xs text-gray-600 mt-1">
                        {member.job_title || 'Rehabilitation Clinician'} ·{' '}
                        {member.department || 'Clinical Services'} (
                        {member.employment_type || 'Full-Time'})
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500 mt-1">
                        {member.hire_date && (
                          <span>Hired: {member.hire_date}</span>
                        )}
                        {member.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {member.phone}
                          </span>
                        )}
                        {member.offboarded_date && (
                          <span className="text-red-600 font-medium">
                            Access revoked: {member.offboarded_date}
                          </span>
                        )}
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="shrink-0">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/dashboard/staff/${member.id}`}
                            className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            HR Record
                          </Link>
                          {member.id !== user.id &&
                            (!isOffboarded ? (
                              <form action={offboardStaffMember}>
                                <input
                                  type="hidden"
                                  name="staffId"
                                  value={member.id}
                                />
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  Offboard &amp; Revoke Access
                                </button>
                              </form>
                            ) : (
                              <form action={reactivateStaffMember}>
                                <input
                                  type="hidden"
                                  name="staffId"
                                  value={member.id}
                                />
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-100"
                                >
                                  Restore Access
                                </button>
                              </form>
                            ))}
                        </div>
                      </div>
                    )}
                    {!isAdmin && member.id === user.id && (
                      <Link
                        href={`/dashboard/staff/${member.id}`}
                        className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        My HR Record
                      </Link>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Pending Onboarding Invitations */}
          {pendingInvites.length > 0 && (
            <div className="bg-white border border-amber-200 rounded-xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <Mail className="w-4 h-4 text-amber-600" />
                Pending Onboarding Invitations ({pendingInvites.length})
              </h3>
              <div className="divide-y divide-gray-100 text-xs">
                {pendingInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-gray-900">
                        {inv.full_name}{' '}
                        <span className="font-normal text-gray-500">
                          ({inv.email})
                        </span>
                      </p>
                      <p className="text-gray-500">
                        {inv.job_title} · {inv.department} · Role:{' '}
                        <span className="capitalize">
                          {inv.role.replace('_', ' ')}
                        </span>
                      </p>
                    </div>

                    {isAdmin && (
                      <form action={revokeStaffInvitation}>
                        <input
                          type="hidden"
                          name="invitationId"
                          value={inv.id}
                        />
                        <button
                          type="submit"
                          className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          Revoke
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Contracts & Certifications + Live Working-Hour Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Contracts & Professional Certifications */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-teal-600" />
              Contracts &amp; Certifications
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Track clinical practice licenses, employment contracts, and
              renewal dates.
            </p>
          </div>

          {isAdmin ? (
            <form action={addStaffCertification} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Staff Member *
              </label>
              <select
                name="staffId"
                required
                defaultValue={user.id}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Record Type
                </label>
                <select
                  name="credentialType"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="Clinical License">Clinical License</option>
                  <option value="Employment Contract">
                    Employment Contract
                  </option>
                  <option value="Specialist Certification">
                    Specialist Certification
                  </option>
                  <option value="First Aid / CPR">First Aid / CPR</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  License / Ref #
                </label>
                <input
                  name="referenceNumber"
                  type="text"
                  placeholder="e.g. MCM-2026-884"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Credential / Contract Title *
              </label>
              <input
                name="title"
                type="text"
                required
                placeholder="e.g. Medical Council Annual Practicing Certificate"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Issue / Start Date
                </label>
                <input
                  name="issueDate"
                  type="date"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Expiry / Renewal Date
                </label>
                <input
                  name="expiryDate"
                  type="date"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 px-4 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              Save Contract / Certification
            </button>
            </form>
          ) : (
            <p className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
              Centre administrators maintain contracts and credential records.
            </p>
          )}

          {/* Recorded Certifications List */}
          {certifications.length > 0 && (
            <div className="pt-4 border-t border-gray-100 space-y-2.5">
              {certifications.map((cert) => {
                const isExpired =
                  cert.expiry_date && cert.expiry_date < todayIso
                return (
                  <div
                    key={cert.id}
                    className="p-3 rounded-lg bg-gray-50 border border-gray-100 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-gray-900">
                        {cert.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          isExpired
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {isExpired ? 'Expired' : 'Active'}
                      </span>
                    </div>
                    <p className="text-gray-600">
                      {staffNameMap.get(cert.staff_id) || 'Staff'} ·{' '}
                      {cert.credential_type}
                      {cert.reference_number ? ` (#${cert.reference_number})` : ''}
                    </p>
                    {cert.expiry_date && (
                      <p className="text-gray-500 flex items-center gap-1">
                        {isExpired && (
                          <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                        )}
                        Expires: {cert.expiry_date}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Live Task & Working-Hour Logs */}
        <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              Live Task &amp; Working-Hour Logs
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Record daily clinical hours, IEP documentation, and operational
              tasks.
            </p>
          </div>

          <form
            action={logStaffActivity}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-gray-50 p-4 rounded-xl border border-gray-200"
          >
            <div className="sm:col-span-4">
              {isAdmin ? (
                <>
                  <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                    Staff Member
                  </label>
                  <select
                    name="staffId"
                    defaultValue={user.id}
                    className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {activeStaff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700">
                  Logging for you
                  <input type="hidden" name="staffId" value={user.id} />
                </div>
              )}
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                Activity Category
              </label>
              <select
                name="activityCategory"
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="Direct Clinical Care">Direct Clinical Care</option>
                <option value="IEP & Assessment Prep">
                  IEP &amp; Assessment Prep
                </option>
                <option value="Outreach & Home Visits">
                  Outreach &amp; Home Visits
                </option>
                <option value="Centre Administration">
                  Centre Administration
                </option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                Hours *
              </label>
              <input
                name="hoursWorked"
                type="number"
                step="0.5"
                min="0.5"
                max="24"
                required
                defaultValue="4.0"
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                Date
              </label>
              <input
                name="logDate"
                type="date"
                defaultValue={todayIso}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="sm:col-span-7">
              <input
                name="taskSummary"
                type="text"
                required
                placeholder="Describe completed therapy sessions, evaluations, or administrative work..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="sm:col-span-3">
              <select
                name="status"
                defaultValue="completed"
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full py-2 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Log
              </button>
            </div>
          </form>

          {/* Activity Logs Feed */}
          {activityLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 border border-dashed border-gray-200 rounded-xl">
              No working-hour or task logs recorded yet. Use the form above to
              log your first shift or clinical activity.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-900">
                        {staffNameMap.get(log.staff_id) || 'Staff Member'}
                      </span>
                      <span className="bg-teal-50 text-teal-700 border border-teal-200 px-2 py-0.5 rounded-full text-[11px] font-medium">
                        {log.activity_category}
                      </span>
                      <span className="text-gray-400">{log.log_date}</span>
                    </div>
                    <p className="text-gray-700 mt-1">{log.task_summary}</p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-bold text-gray-900 bg-gray-100 px-2.5 py-1 rounded-md">
                      {Number(log.hours_worked).toFixed(1)} hrs
                    </span>

                    {log.status === 'completed' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Done
                      </span>
                    ) : isAdmin || log.staff_id === user.id ? (
                      <form action={completeActivityLog}>
                        <input type="hidden" name="logId" value={log.id} />
                        <button
                          type="submit"
                          className="px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold transition cursor-pointer"
                        >
                          Mark Done
                        </button>
                      </form>
                    ) : (
                      <span className="font-semibold text-amber-700">
                        {log.status.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading staff directory &amp; activity logs...
        </div>
      }
    >
      <StaffDirectoryContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}