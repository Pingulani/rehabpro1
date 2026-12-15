import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Banknote, CalendarDays } from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  saveMonthlyPayrollDraft,
  transitionMonthlyPayroll,
} from './actions'
import { PrintPayslipButton } from './PrintPayslipButton'

export const instant = false

interface PayrollRun {
  id: string
  pay_period: string
  period_start: string
  period_end: string
  status: string
  finalized_at: string | null
  paid_at: string | null
  total_gross: number
  total_deductions: number
  total_net: number
  created_at: string
}

interface PayrollEntry {
  id: string
  payroll_run_id: string
  staff_id: string
  base_pay: number
  allowances: number
  deductions: number
  net_pay: number
  staff?: { full_name: string } | { full_name: string }[] | null
  run?: {
    id: string
    period_start: string
    period_end: string
    status: string
    finalized_at: string | null
    paid_at: string | null
  } | {
    id: string
    period_start: string
    period_end: string
    status: string
    finalized_at: string | null
    paid_at: string | null
  }[] | null
}

interface ActiveStaff {
  id: string
  full_name: string
}

function money(value: number) {
  return `${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} MWK`
}

function displayMonth(periodStart: string) {
  return new Date(`${periodStart}T00:00:00`).toLocaleDateString('en-MW', {
    month: 'long',
    year: 'numeric',
  })
}

function payrollRunStatus(run: Pick<PayrollRun, 'status' | 'finalized_at' | 'paid_at'>) {
  if (run.paid_at || run.status === 'paid') return 'paid'
  if (
    run.finalized_at ||
    run.status === 'finalized' ||
    run.status === 'approved'
  ) {
    return 'approved'
  }
  return run.status
}

function PayrollStatus({ status }: { status: string }) {
  const styles: Record<string, string> = {
    draft: 'border-amber-200 bg-amber-50 text-amber-800',
    approved: 'border-blue-200 bg-blue-50 text-blue-800',
    paid: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  }
  return (
    <span
      className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${styles[status] || styles.draft}`}
    >
      {status}
    </span>
  )
}

function Payslip({
  entry,
  periodStart,
  status,
  staffName,
}: {
  entry: PayrollEntry
  periodStart: string
  status: string
  staffName: string
}) {
  const targetId = `payslip-${entry.id}`
  return (
    <article
      id={targetId}
      className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-gray-900">{staffName}</h3>
          <p className="text-xs text-gray-500">{displayMonth(periodStart)}</p>
        </div>
        <div className="flex items-center gap-2">
          <PayrollStatus status={status} />
          <PrintPayslipButton targetId={targetId} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-gray-500">Base pay</dt>
          <dd className="font-semibold text-gray-900">{money(entry.base_pay)}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">Allowances</dt>
          <dd className="font-semibold text-gray-900">{money(entry.allowances)}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">Manual deductions</dt>
          <dd className="font-semibold text-gray-900">{money(entry.deductions)}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">Net pay</dt>
          <dd className="font-bold text-teal-700">{money(entry.net_pay)}</dd>
        </div>
      </dl>
      <p className="text-[11px] text-gray-500">
        Net pay is calculated from entered base pay and allowances, less manually
        entered deductions. This record does not confirm a bank transfer.
      </p>
    </article>
  )
}

async function PayrollContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    month?: string
    error?: string
    success?: string
  }>
}) {
  await connection()
  const params = await searchParamsPromise
  const currentMonth = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Blantyre',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())
  const selectedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month || '')
    ? params.month!
    : currentMonth
  const selectedStart = `${selectedMonth}-01`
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

  const isAdmin = profile.role === 'centre_admin'

  if (!isAdmin) {
    const { data, error } = await supabase
      .from('payroll_entries')
      .select(
        'id, payroll_run_id, staff_id, base_pay, allowances, deductions, net_pay, run:payroll_runs!inner(id, period_start, period_end, status, finalized_at, paid_at)'
      )
      .eq('staff_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      throw new Error(`Could not load your payslips: ${error.message}`)
    }

    const entries = (data as PayrollEntry[] | null) || []

    return (
      <div className="space-y-6">
        <header>
          <p className="flex items-center gap-2 text-sm font-semibold text-teal-700">
            <Banknote className="h-4 w-4" />
            Staff payroll
          </p>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">My Payslips</h1>
          <p className="mt-1 text-sm text-gray-600">
            View and print payroll records published by your centre administrator.
          </p>
        </header>
        {entries.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
            No payslips are available yet.
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => {
              const run = Array.isArray(entry.run) ? entry.run[0] : entry.run
              if (!run) return null
              return (
                <Payslip
                  key={entry.id}
                  entry={entry}
                  periodStart={run.period_start}
                  status={payrollRunStatus(run)}
                  staffName="Your payslip"
                />
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const [
    { data: staffData, error: staffError },
    { data: runData, error: runError },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('organization_id', profile.organization_id)
      .eq('status', 'active')
      .order('full_name', { ascending: true }),
    supabase
      .from('payroll_runs')
      .select(
        'id, pay_period, period_start, period_end, status, finalized_at, paid_at, total_gross, total_deductions, total_net, created_at'
      )
      .eq('organization_id', profile.organization_id)
      .order('period_start', { ascending: false }),
  ])

  if (staffError || runError) {
    throw new Error(
      `Could not load payroll: ${staffError?.message || runError?.message}`
    )
  }

  const staff = (staffData as ActiveStaff[] | null) || []
  const runs = (runData as PayrollRun[] | null) || []
  const runIds = runs.map((run) => run.id)
  let entries: PayrollEntry[] = []

  if (runIds.length > 0) {
    const { data, error } = await supabase
      .from('payroll_entries')
      .select(
        'id, payroll_run_id, staff_id, base_pay, allowances, deductions, net_pay, staff:profiles!payroll_entries_staff_org_fkey(full_name)'
      )
      .eq('organization_id', profile.organization_id)
      .in('payroll_run_id', runIds)

    if (error) {
      throw new Error(`Could not load payroll entries: ${error.message}`)
    }
    entries = (data as PayrollEntry[] | null) || []
  }

  const selectedRun = runs.find((run) => run.period_start === selectedStart)
  const selectedRunStatus = selectedRun ? payrollRunStatus(selectedRun) : null
  const selectedEntries = selectedRun
    ? entries.filter((entry) => entry.payroll_run_id === selectedRun.id)
    : []
  const isLegacyAggregate =
    !!selectedRun &&
    selectedEntries.length === 0 &&
    (Number(selectedRun.total_gross) > 0 ||
      Number(selectedRun.total_deductions) > 0 ||
      Number(selectedRun.total_net) > 0)
  const selectedEntriesByStaff = new Map(
    selectedEntries.map((entry) => [entry.staff_id, entry])
  )
  const staffNameById = new Map(staff.map((member) => [member.id, member.full_name]))
  const entryCountByRun = new Map<string, number>()
  for (const entry of entries) {
    entryCountByRun.set(
      entry.payroll_run_id,
      (entryCountByRun.get(entry.payroll_run_id) || 0) + 1
    )
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="flex items-center gap-2 text-sm font-semibold text-teal-700">
          <Banknote className="h-4 w-4" />
          Centre operations
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">
          Payroll &amp; Payslips
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Prepare monthly payroll in MWK, review pay records, and track approval
          and payment status.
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

      <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Monthly payroll register
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Enter base pay, allowances, and total deductions manually. Deductions
              cannot exceed gross pay.
            </p>
          </div>
          <form method="get" className="flex items-end gap-2">
            <label className="text-xs font-semibold text-gray-600">
              Payroll month
              <input
                type="month"
                name="month"
                defaultValue={selectedMonth}
                className="mt-1 block rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
              />
            </label>
            <button className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              View
            </button>
          </form>
        </div>

        {staff.length === 0 ? (
          <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
            No active staff profiles are available for payroll.
          </p>
        ) : selectedRun && selectedRunStatus !== 'draft' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-100 bg-blue-50 p-4">
            <p className="text-sm text-blue-900">
              This payroll run is {selectedRunStatus} and can no longer be edited.
            </p>
            <PayrollStatus status={selectedRunStatus || 'draft'} />
          </div>
        ) : isLegacyAggregate ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            This older payroll run contains only centre-level totals, not staff
            line items. It is preserved as read-only so a new draft cannot
            overwrite its historical totals.
          </div>
        ) : (
          <form action={saveMonthlyPayrollDraft} className="space-y-4">
            <input type="hidden" name="month" value={selectedMonth} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Staff member</th>
                    <th className="px-3 py-2">Base pay (MWK)</th>
                    <th className="px-3 py-2">Allowances (MWK)</th>
                    <th className="px-3 py-2">Deductions (MWK)</th>
                    <th className="px-3 py-2">Net pay (MWK)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {staff.map((member) => {
                    const entry = selectedEntriesByStaff.get(member.id)
                    return (
                      <tr key={member.id}>
                        <td className="px-3 py-3 font-semibold text-gray-900">
                          {member.full_name}
                          <input type="hidden" name="staffId" value={member.id} />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            name="basePay"
                            type="number"
                            min="0"
                            max="9999999999.99"
                            step="0.01"
                            required
                            defaultValue={entry?.base_pay ?? ''}
                            aria-label={`${member.full_name} base pay`}
                            className="w-36 rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-gray-900"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            name="allowances"
                            type="number"
                            min="0"
                            max="9999999999.99"
                            step="0.01"
                            required
                            defaultValue={entry?.allowances ?? '0'}
                            aria-label={`${member.full_name} allowances`}
                            className="w-36 rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-gray-900"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            name="deductions"
                            type="number"
                            min="0"
                            max="9999999999.99"
                            step="0.01"
                            required
                            defaultValue={entry?.deductions ?? '0'}
                            aria-label={`${member.full_name} deductions`}
                            className="w-36 rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-gray-900"
                          />
                        </td>
                        <td className="px-3 py-3 text-xs text-gray-500">
                          Calculated when saved
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-gray-500">
                Saving creates or updates a draft. It does not pay staff.
              </p>
              <button className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
                Save draft payroll
              </button>
            </div>
          </form>
        )}

        {selectedRun && selectedRunStatus === 'draft' && selectedEntries.length > 0 && (
          <form action={transitionMonthlyPayroll} className="flex justify-end">
            <input type="hidden" name="payrollRunId" value={selectedRun.id} />
            <input type="hidden" name="targetStatus" value="approved" />
            <input type="hidden" name="month" value={selectedMonth} />
            <button className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100">
              Approve payroll
            </button>
          </form>
        )}
        {selectedRun && selectedRunStatus === 'approved' && (
          <form action={transitionMonthlyPayroll} className="flex justify-end">
            <input type="hidden" name="payrollRunId" value={selectedRun.id} />
            <input type="hidden" name="targetStatus" value="paid" />
            <input type="hidden" name="month" value={selectedMonth} />
            <button className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
              Mark payroll as paid
            </button>
          </form>
        )}
      </section>

      {selectedRun && selectedEntries.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-gray-900">
              {displayMonth(selectedRun.period_start)} payslips
            </h2>
            <PayrollStatus status={selectedRunStatus || selectedRun.status} />
          </div>
          {selectedEntries.map((entry) => (
            <Payslip
              key={entry.id}
              entry={entry}
              periodStart={selectedRun.period_start}
              status={selectedRunStatus || selectedRun.status}
              staffName={staffNameById.get(entry.staff_id) || 'Staff member'}
            />
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900">Payroll history</h2>
        {runs.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-sm text-gray-500">
            No payroll runs have been created yet.
          </div>
        ) : (
          runs.map((run) => {
            const runEntries = entries.filter(
              (entry) => entry.payroll_run_id === run.id
            )
            const totalNet = runEntries.reduce(
              (sum, entry) => sum + Number(entry.net_pay),
              0
            )
            return (
              <article
                key={run.id}
                className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CalendarDays className="h-5 w-5 text-teal-700" />
                    <div>
                      <h3 className="font-bold text-gray-900">
                        {displayMonth(run.period_start)}
                      </h3>
                      <p className="text-xs text-gray-500">
                        {entryCountByRun.get(run.id) || 0} staff payslips · Total
                        net pay{' '}
                        {money(
                          runEntries.length > 0
                            ? totalNet
                            : Number(run.total_net || 0)
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <PayrollStatus status={payrollRunStatus(run)} />
                    {run.period_start !== selectedStart && (
                      <a
                        href={`/dashboard/payroll?month=${run.period_start.slice(0, 7)}`}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        Open
                      </a>
                    )}
                  </div>
                </div>
              </article>
            )
          })
        )}
      </section>
      <p className="text-xs text-gray-500">
        This MVP records manually entered payroll in MWK. It does not calculate
        statutory taxes, pension, attendance-based adjustments, or transfer funds.
      </p>
    </div>
  )
}

export default function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; error?: string; success?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          Loading payroll records...
        </div>
      }
    >
      <PayrollContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}
