import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  BadgeDollarSign,
  Building2,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Printer,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  generatePayrollRun,
  saveSalaryStructure,
  togglePayslipPaid,
  updatePayrollRunStatus,
} from './actions'

export const instant = false

interface StaffOption {
  id: string
  full_name: string
  email: string | null
  role: string
}

interface SalaryStructureRow {
  id: string
  staff_id: string
  pay_frequency: string
  base_salary: number
  housing_allowance: number
  transport_allowance: number
  other_allowances: number
  tax_rate_pct: number
  pension_deduction: number
  other_deductions: number
  overtime_hourly_rate: number
  bank_name: string | null
  bank_account_number: string | null
}

interface PayrollRunRow {
  id: string
  pay_period: string
  period_start: string
  period_end: string
  status: string
  total_gross: number
  total_deductions: number
  total_net: number
  created_at: string
}

interface PayslipRow {
  id: string
  payroll_run_id: string
  staff_id: string
  pay_period: string
  base_salary: number
  allowances_total: number
  overtime_hours: number
  overtime_pay: number
  unpaid_leave_days: number
  unpaid_leave_deduction: number
  tax_deduction: number
  other_deductions: number
  gross_pay: number
  net_pay: number
  payment_status: string
  notes: string | null
}

function formatMoney(amount: number) {
  return `$${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function RunStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    draft: 'bg-amber-50 text-amber-700 border-amber-200',
    finalized: 'bg-teal-50 text-teal-700 border-teal-200',
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.draft
      }`}
    >
      {status}
    </span>
  )
}

async function PayrollContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    run?: string
    error?: string
    success?: string
  }>
}) {
  await connection()
  const params = await searchParamsPromise
  const selectedRunId = params.run
  const errorMessage = params.error
  const successMessage = params.success

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const defaultPeriodLabel = now.toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  })
  const defaultStart = `${year}-${month}-01`
  const lastDay = new Date(year, now.getMonth() + 1, 0).getDate()
  const defaultEnd = `${year}-${month}-${String(lastDay).padStart(2, '0')}`

  const [
    { data: myProfile },
    { data: staffData },
    { data: structuresData },
    { data: runsData },
    { data: payslipsData },
  ] = await Promise.all([
    supabase.from('profiles').select('role, full_name').eq('id', user.id).single(),
    supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .eq('status', 'active')
      .order('full_name', { ascending: true }),
    supabase.from('staff_salary_structures').select('*'),
    supabase
      .from('payroll_runs')
      .select('*')
      .order('period_start', { ascending: false }),
    supabase
      .from('payslips')
      .select('*')
      .order('created_at', { ascending: false }),
  ])

  const isAdmin = myProfile?.role === 'centre_admin'
  const staffList = (staffData as StaffOption[] | null) || []
  const structures = (structuresData as SalaryStructureRow[] | null) || []
  const runs = (runsData as PayrollRunRow[] | null) || []
  const allPayslips = (payslipsData as PayslipRow[] | null) || []

  const staffMap = new Map<string, StaffOption>()
  for (const s of staffList) {
    staffMap.set(s.id, s)
  }

  const activeRun =
    runs.find((r) => r.id === selectedRunId) || runs[0] || null

  const displayedPayslips = activeRun
    ? allPayslips.filter((p) => p.payroll_run_id === activeRun.id)
    : allPayslips

  const latestGross = Number(activeRun?.total_gross || 0)
  const latestDeductions = Number(activeRun?.total_deductions || 0)
  const latestNet = Number(activeRun?.total_net || 0)

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Payroll Management &amp; Payslips
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Configure salary structures, integrate leave &amp; overtime logs,
            generate monthly payroll registers, and print staff payslips.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium bg-white border border-gray-200 px-3.5 py-2 rounded-lg text-gray-700">
          <CreditCard className="w-4 h-4 text-teal-600" />
          <span>
            Active Pay Structures:{' '}
            <strong className="text-gray-900">{structures.length}</strong> /{' '}
            {staffList.length} staff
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

      {/* Admin KPI Strip */}
      {isAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-gray-500">
              Configured Staff
            </p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {structures.length}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Ready for payroll runs
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-gray-500">
              {activeRun ? `${activeRun.pay_period} Gross` : 'Latest Gross'}
            </p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {formatMoney(latestGross)}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Base + allowances + overtime
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-gray-500">
              Total Deductions
            </p>
            <p className="text-2xl font-bold text-amber-700 mt-1">
              {formatMoney(latestDeductions)}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Tax, pension &amp; unpaid leave
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-gray-500">
              Net Disbursement
            </p>
            <p className="text-2xl font-bold text-teal-700 mt-1">
              {formatMoney(latestNet)}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Take-home payroll total
            </p>
          </div>
        </div>
      )}

      {/* Section 1 (Admin): Configure Staff Salary Structure + Existing Structures */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Salary Structure Form */}
          <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-teal-600" />
              Set Staff Salary Structure
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-4">
              Define base pay, allowances, tax/pension deductions, overtime
              rate, and bank account details.
            </p>

            <form action={saveSalaryStructure} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Staff Member *
                  </label>
                  <select
                    name="staffId"
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Pay Frequency
                  </label>
                  <select
                    name="payFrequency"
                    defaultValue="monthly"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="biweekly">Bi-Weekly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Base Salary ($) *
                  </label>
                  <input
                    name="baseSalary"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="1200.00"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Overtime Rate ($/hr)
                  </label>
                  <input
                    name="overtimeHourlyRate"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue="0"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Housing ($)
                  </label>
                  <input
                    name="housingAllowance"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue="0"
                    className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Transport ($)
                  </label>
                  <input
                    name="transportAllowance"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue="0"
                    className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Other Allow. ($)
                  </label>
                  <input
                    name="otherAllowances"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue="0"
                    className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Tax Rate (%)
                  </label>
                  <input
                    name="taxRatePct"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    defaultValue="0"
                    className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Pension ($)
                  </label>
                  <input
                    name="pensionDeduction"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue="0"
                    className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Other Ded. ($)
                  </label>
                  <input
                    name="otherDeductions"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue="0"
                    className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Bank Name
                  </label>
                  <input
                    name="bankName"
                    type="text"
                    placeholder="e.g. National Bank"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Account Number
                  </label>
                  <input
                    name="bankAccountNumber"
                    type="text"
                    placeholder="e.g. 1004829104"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
              >
                Save Salary Structure
              </button>
            </form>
          </div>

          {/* Right: Active Staff Compensation Directory */}
          <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-600" />
                Staff Compensation Structures ({structures.length})
              </h2>
              <span className="text-xs text-gray-500">
                Base + Allowances − Deductions
              </span>
            </div>

            {structures.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500 border border-dashed border-gray-200 rounded-xl">
                No staff salary structures configured yet. Use the form on the
                left to set compensation for your team.
              </div>
            ) : (
              <div className="space-y-3">
                {structures.map((st) => {
                  const staff = staffMap.get(st.staff_id)
                  const totalAllowances =
                    Number(st.housing_allowance || 0) +
                    Number(st.transport_allowance || 0) +
                    Number(st.other_allowances || 0)
                  const grossEst = Number(st.base_salary || 0) + totalAllowances

                  return (
                    <div
                      key={st.id}
                      className="p-4 rounded-xl bg-gray-50 border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-gray-900">
                            {staff?.full_name || 'Staff Member'}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-600 capitalize">
                            {st.pay_frequency}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">
                          Base:{' '}
                          <strong>{formatMoney(st.base_salary)}</strong> ·
                          Allowances:{' '}
                          <strong>{formatMoney(totalAllowances)}</strong> · Tax:{' '}
                          <strong>{st.tax_rate_pct}%</strong> · OT:{' '}
                          <strong>
                            {formatMoney(st.overtime_hourly_rate)}/hr
                          </strong>
                        </p>
                        {(st.bank_name || st.bank_account_number) && (
                          <p className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
                            <Building2 className="w-3 h-3" />
                            {st.bank_name || 'Bank'} ·{' '}
                            {st.bank_account_number || 'No account on file'}
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="text-[11px] uppercase font-semibold text-gray-400">
                          Standard Gross
                        </p>
                        <p className="text-base font-bold text-teal-700">
                          {formatMoney(grossEst)}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Section 2: Generate Payroll Run (Admin) + Payroll Runs Register */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {isAdmin && (
          <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <BadgeDollarSign className="w-4 h-4 text-teal-600" />
              Run Monthly Payroll
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-4">
              Automatically imports approved unpaid leave days and logged
              overtime hours for the selected pay period.
            </p>

            <form action={generatePayrollRun} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Pay Period Label *
                </label>
                <input
                  name="payPeriod"
                  type="text"
                  required
                  defaultValue={defaultPeriodLabel}
                  placeholder="e.g. December 2026"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Period Start *
                  </label>
                  <input
                    name="periodStart"
                    type="date"
                    required
                    defaultValue={defaultStart}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Period End *
                  </label>
                  <input
                    name="periodEnd"
                    type="date"
                    required
                    defaultValue={defaultEnd}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-teal-50 border border-teal-100 text-[11px] text-teal-800 space-y-1">
                <p className="font-semibold">Automatic Integrations Active:</p>
                <p>
                  • Deducts approved <strong>Unpaid Leave</strong> days within
                  period dates.
                </p>
                <p>
                  • Adds <strong>Overtime Pay</strong> from logged overtime /
                  excess hours.
                </p>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
              >
                Generate Payroll &amp; Payslips
              </button>
            </form>
          </div>
        )}

        {/* Right (or Full Width for Staff): Payroll Runs Register */}
        <div
          className={`${
            isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
          } bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-teal-600" />
              Payroll Runs Register ({runs.length})
            </h2>
            <span className="text-xs text-gray-500">
              Click a period to inspect payslips
            </span>
          </div>

          {runs.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 border border-dashed border-gray-200 rounded-xl">
              No payroll runs generated yet.
            </div>
          ) : (
            <div className="space-y-3">
              {runs.map((run) => {
                const isSelected = activeRun?.id === run.id
                return (
                  <div
                    key={run.id}
                    className={`p-4 rounded-xl border transition ${
                      isSelected
                        ? 'bg-teal-50/40 border-teal-300'
                        : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/dashboard/payroll?run=${run.id}`}
                            className="font-bold text-sm text-gray-900 hover:text-teal-700"
                          >
                            {run.pay_period}
                          </Link>
                          <RunStatusBadge status={run.status} />
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {run.period_start} to {run.period_end}
                        </p>
                      </div>

                      <div className="text-right text-xs">
                        <p className="text-gray-500">
                          Gross:{' '}
                          <strong className="text-gray-900">
                            {formatMoney(run.total_gross)}
                          </strong>{' '}
                          · Ded:{' '}
                          <strong className="text-amber-700">
                            {formatMoney(run.total_deductions)}
                          </strong>
                        </p>
                        <p className="text-sm font-bold text-teal-700 mt-0.5">
                          Net: {formatMoney(run.total_net)}
                        </p>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="mt-3 pt-3 border-t border-gray-200/70 flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/dashboard/payroll?run=${run.id}`}
                          className="text-xs font-semibold text-teal-700 hover:underline"
                        >
                          {isSelected ? 'Viewing Payslips Below' : 'View Payslips'}
                        </Link>

                        <form
                          action={updatePayrollRunStatus}
                          className="flex items-center gap-2"
                        >
                          <input type="hidden" name="runId" value={run.id} />
                          {run.status === 'draft' && (
                            <button
                              type="submit"
                              name="status"
                              value="finalized"
                              className="px-3 py-1 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
                            >
                              Finalize Run
                            </button>
                          )}
                          {run.status !== 'paid' && (
                            <button
                              type="submit"
                              name="status"
                              value="paid"
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mark All Paid
                            </button>
                          )}
                        </form>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Generated Payslips Table & Printable Statements */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              {activeRun
                ? `Payslips — ${activeRun.pay_period}`
                : 'Generated Payslips'}
            </h2>
            <p className="text-xs text-gray-500">
              Open any payslip to view itemized earnings/deductions or print a
              PDF statement.
            </p>
          </div>
          <span className="text-xs font-semibold text-gray-600">
            {displayedPayslips.length} payslip(s)
          </span>
        </div>

        {displayedPayslips.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl">
            No payslips available for this selection yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 uppercase text-[11px]">
                  <th className="py-2.5 pr-3">Staff Member</th>
                  <th className="py-2.5 px-3">Base + Allow.</th>
                  <th className="py-2.5 px-3">Overtime</th>
                  <th className="py-2.5 px-3">Leave / Tax / Ded.</th>
                  <th className="py-2.5 px-3">Net Pay</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {displayedPayslips.map((slip) => {
                  const staff = staffMap.get(slip.staff_id)
                  const totalDed =
                    Number(slip.unpaid_leave_deduction || 0) +
                    Number(slip.tax_deduction || 0) +
                    Number(slip.other_deductions || 0)

                  return (
                    <tr key={slip.id} className="hover:bg-gray-50/70">
                      <td className="py-3 pr-3">
                        <p className="font-bold text-gray-900">
                          {staff?.full_name || myProfile?.full_name || 'Staff'}
                        </p>
                        {slip.notes && (
                          <p className="text-[11px] text-gray-500">
                            {slip.notes}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3 text-gray-700">
                        {formatMoney(
                          Number(slip.base_salary) +
                            Number(slip.allowances_total)
                        )}
                      </td>

                      <td className="py-3 px-3 text-gray-700">
                        {slip.overtime_hours > 0
                          ? `${slip.overtime_hours}h (${formatMoney(
                              slip.overtime_pay
                            )})`
                          : '$0.00'}
                      </td>

                      <td className="py-3 px-3 text-amber-700 font-medium">
                        −{formatMoney(totalDed)}
                      </td>

                      <td className="py-3 px-3 font-bold text-teal-700 text-sm">
                        {formatMoney(slip.net_pay)}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                            slip.payment_status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {slip.payment_status}
                        </span>
                      </td>

                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {isAdmin && (
                            <form action={togglePayslipPaid}>
                              <input
                                type="hidden"
                                name="payslipId"
                                value={slip.id}
                              />
                              <input
                                type="hidden"
                                name="runId"
                                value={slip.payroll_run_id}
                              />
                              <input
                                type="hidden"
                                name="nextStatus"
                                value={
                                  slip.payment_status === 'paid'
                                    ? 'pending'
                                    : 'paid'
                                }
                              />
                              <button
                                type="submit"
                                className="px-2.5 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 font-medium transition cursor-pointer"
                              >
                                {slip.payment_status === 'paid'
                                  ? 'Undo Paid'
                                  : 'Mark Paid'}
                              </button>
                            </form>
                          )}

                          <Link
                            href={`/dashboard/payroll/${slip.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-700 text-white font-semibold transition"
                          >
                            <Printer className="w-3 h-3" />
                            Payslip
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{
    run?: string
    error?: string
    success?: string
  }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading payroll register &amp; salary structures...
        </div>
      }
    >
      <PayrollContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}