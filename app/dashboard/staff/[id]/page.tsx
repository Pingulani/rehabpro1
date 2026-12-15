import Link from 'next/link'
import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { connection } from 'next/server'
import { ArrowLeft, Briefcase, ShieldCheck } from 'lucide-react'
import { createClient } from '../../../../utils/supabase/server'
import { saveEmployeeRecord } from '../actions'

export const instant = false

interface EmployeeRecord {
  address: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  contract_end_date: string | null
  manager_id: string | null
  qualifications: string | null
  professional_development_notes: string | null
}

interface ManagerOption {
  id: string
  full_name: string
}

async function EmployeeRecordContent({
  paramsPromise,
  searchParamsPromise,
}: {
  paramsPromise: Promise<{ id: string }>
  searchParamsPromise: Promise<{ error?: string; success?: string }>
}) {
  await connection()
  const { id } = await paramsPromise
  const { error, success } = await searchParamsPromise
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const [
    { data: viewer, error: viewerError },
    { data: staff, error: staffError },
    { data: record, error: recordError },
  ] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('organization_id, role, status')
        .eq('id', user.id)
        .single(),
      supabase
        .from('profiles')
        .select(
          'id, full_name, role, status, job_title, department, employment_type, phone, hire_date, annual_leave_allowance, sick_leave_allowance'
        )
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('employee_records')
        .select(
          'address, emergency_contact_name, emergency_contact_phone, contract_end_date, manager_id, qualifications, professional_development_notes'
        )
        .eq('staff_id', id)
        .maybeSingle(),
    ])

  if (viewerError || staffError || recordError) {
    throw new Error(
      `Could not load employee record: ${
        viewerError?.message || staffError?.message || recordError?.message
      }`
    )
  }

  if (
    !viewer?.organization_id ||
    viewer.status !== 'active' ||
    !staff ||
    (viewer.role !== 'centre_admin' && user.id !== id)
  ) {
    notFound()
  }

  const isAdmin = viewer.role === 'centre_admin'
  const { data: managerData, error: managerError } = isAdmin
    ? await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('organization_id', viewer.organization_id)
        .eq('status', 'active')
        .order('full_name', { ascending: true })
    : { data: [], error: null }
  if (managerError) {
    throw new Error(`Could not load reporting managers: ${managerError.message}`)
  }
  const managers = (managerData as ManagerOption[] | null) || []
  const employeeRecord = record as EmployeeRecord | null

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/dashboard/staff"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-teal-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Staff Directory
      </Link>

      <header>
        <p className="flex items-center gap-2 text-sm font-medium text-teal-700">
          <Briefcase className="h-4 w-4" />
          Employee record
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">
          {staff.full_name}
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          {staff.job_title || 'Staff member'} · {staff.department || 'Centre'}
          {staff.phone ? ` · ${staff.phone}` : ''}
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {isAdmin ? (
        <form
          action={saveEmployeeRecord}
          className="space-y-5 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
        >
          <input type="hidden" name="staffId" value={staff.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-gray-700">
              Home address
              <textarea
                name="address"
                rows={2}
                defaultValue={employeeRecord?.address || ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Reporting manager
              <select
                name="managerId"
                defaultValue={employeeRecord?.manager_id || ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">No manager assigned</option>
                {managers
                  .filter((manager) => manager.id !== staff.id)
                  .map((manager) => (
                    <option key={manager.id} value={manager.id}>
                      {manager.full_name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-sm font-medium text-gray-700">
              Emergency contact name
              <input
                name="emergencyContactName"
                type="text"
                defaultValue={employeeRecord?.emergency_contact_name || ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Emergency contact phone
              <input
                name="emergencyContactPhone"
                type="tel"
                defaultValue={employeeRecord?.emergency_contact_phone || ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Contract end date
              <input
                name="contractEndDate"
                type="date"
                defaultValue={employeeRecord?.contract_end_date || ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Annual leave entitlement (days)
              <input
                name="annualLeaveAllowance"
                type="number"
                min="0"
                max="365"
                step="0.5"
                required
                defaultValue={staff.annual_leave_allowance ?? 21}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Sick leave entitlement (days)
              <input
                name="sickLeaveAllowance"
                type="number"
                min="0"
                max="365"
                step="0.5"
                required
                defaultValue={staff.sick_leave_allowance ?? 14}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-gray-700 sm:col-span-2">
              Qualifications and professional registrations
              <textarea
                name="qualifications"
                rows={3}
                defaultValue={employeeRecord?.qualifications || ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-gray-700 sm:col-span-2">
              Training and professional development
              <textarea
                name="professionalDevelopmentNotes"
                rows={3}
                defaultValue={
                  employeeRecord?.professional_development_notes || ''
                }
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            These HR details are visible only to this staff member and centre
            administrators. Salary and identity-document storage are not
            included in this initial workflow.
          </div>

          <button
            type="submit"
            className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Save Employee Record
          </button>
        </form>
      ) : (
        <dl className="grid gap-4 rounded-xl border border-gray-200 bg-white p-6 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-medium text-gray-500">Address</dt>
            <dd className="mt-1 text-gray-900">{employeeRecord?.address || 'Not recorded'}</dd>
          </div>
          <div>
            <dt className="font-medium text-gray-500">Emergency contact</dt>
            <dd className="mt-1 text-gray-900">
              {employeeRecord?.emergency_contact_name || 'Not recorded'}
              {employeeRecord?.emergency_contact_phone
                ? ` · ${employeeRecord.emergency_contact_phone}`
                : ''}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-gray-500">Annual leave allowance</dt>
            <dd className="mt-1 text-gray-900">
              {staff.annual_leave_allowance ?? 21} days
            </dd>
          </div>
          <div>
            <dt className="font-medium text-gray-500">Sick leave allowance</dt>
            <dd className="mt-1 text-gray-900">
              {staff.sick_leave_allowance ?? 14} days
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-medium text-gray-500">Qualifications</dt>
            <dd className="mt-1 whitespace-pre-wrap text-gray-900">
              {employeeRecord?.qualifications || 'Not recorded'}
            </dd>
          </div>
        </dl>
      )}
    </div>
  )
}

export default function EmployeeRecordPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string; success?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">
          Loading employee record...
        </div>
      }
    >
      <EmployeeRecordContent
        paramsPromise={params}
        searchParamsPromise={searchParams}
      />
    </Suspense>
  )
}
