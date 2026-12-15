import Link from 'next/link'
import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { connection } from 'next/server'
import { ArrowLeft, Building2, CheckCircle2, Clock } from 'lucide-react'
import { createClient } from '../../../../utils/supabase/server'
import { PrintButton } from './PrintButton'

export const instant = false

function formatMoney(amount: number) {
  return `$${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

async function PayslipDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>
}) {
  await connection()
  const { id } = await paramsPromise

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: payslip } = await supabase
    .from('payslips')
    .select('*')
    .eq('id', id)
    .single()

  if (!payslip) {
    notFound()
  }

  const [{ data: staff }, { data: org }, { data: structure }, { data: run }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('full_name, email, role')
        .eq('id', payslip.staff_id)
        .single(),
      supabase
        .from('organizations')
        .select('name')
        .eq('id', payslip.organization_id)
        .single(),
      supabase
        .from('staff_salary_structures')
        .select(
          'pay_frequency, housing_allowance, transport_allowance, other_allowances, pension_deduction, other_deductions, bank_name, bank_account_number'
        )
        .eq('staff_id', payslip.staff_id)
        .single(),
      supabase
        .from('payroll_runs')
        .select('period_start, period_end, status')
        .eq('id', payslip.payroll_run_id)
        .single(),
    ])

  const totalDeductions =
    Number(payslip.unpaid_leave_deduction || 0) +
    Number(payslip.tax_deduction || 0) +
    Number(payslip.other_deductions || 0)

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Top Action Bar (Hidden when printing) */}
      <div className="flex items-center justify-between gap-4 print:hidden">
        <Link
          href={`/dashboard/payroll?run=${payslip.payroll_run_id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Payroll Register
        </Link>

        <PrintButton />
      </div>

      {/* Printable Payslip Sheet */}
      <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm space-y-6 print:border-0 print:shadow-none print:p-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b border-gray-200">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              {org?.name || 'RehabPro Rehabilitation Centre'}
            </p>
            <h1 className="text-2xl font-bold text-gray-900 mt-1">
              Employee Payslip
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Pay Period: <strong>{payslip.pay_period}</strong>
              {run && ` (${run.period_start} to ${run.period_end})`}
            </p>
          </div>

          <div className="sm:text-right">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border capitalize ${
                payslip.payment_status === 'paid'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {payslip.payment_status === 'paid' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              Payment {payslip.payment_status}
            </span>
            <p className="text-[11px] text-gray-400 mt-2">
              Ref: {payslip.id.slice(0, 8).toUpperCase()}
            </p>
          </div>
        </div>

        {/* Employee & Payment Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100 text-xs">
          <div className="space-y-1">
            <p className="text-gray-400 uppercase font-semibold text-[10px]">
              Employee Details
            </p>
            <p className="text-sm font-bold text-gray-900">
              {staff?.full_name || 'Staff Member'}
            </p>
            <p className="text-gray-600 capitalize">
              Role: {staff?.role?.replace('_', ' ') || 'Clinical Staff'}
            </p>
            {staff?.email && <p className="text-gray-500">{staff.email}</p>}
          </div>

          <div className="space-y-1 sm:text-right">
            <p className="text-gray-400 uppercase font-semibold text-[10px]">
              Disbursement Account
            </p>
            <p className="text-sm font-semibold text-gray-900 flex items-center sm:justify-end gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-teal-600" />
              {structure?.bank_name || 'Direct Deposit / Cash'}
            </p>
            <p className="text-gray-600">
              Account: {structure?.bank_account_number || 'On File'}
            </p>
            <p className="text-gray-500 capitalize">
              Frequency: {structure?.pay_frequency || 'Monthly'}
            </p>
          </div>
        </div>

        {/* Earnings & Deductions Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Earnings */}
          <div className="border border-gray-200 rounded-xl p-4 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700 pb-2 border-b border-gray-100">
              Earnings
            </h2>

            <div className="flex justify-between text-xs text-gray-700">
              <span>Base Salary</span>
              <span className="font-medium">
                {formatMoney(payslip.base_salary)}
              </span>
            </div>

            {structure && Number(structure.housing_allowance) > 0 && (
              <div className="flex justify-between text-xs text-gray-700">
                <span>Housing Allowance</span>
                <span className="font-medium">
                  {formatMoney(structure.housing_allowance)}
                </span>
              </div>
            )}

            {structure && Number(structure.transport_allowance) > 0 && (
              <div className="flex justify-between text-xs text-gray-700">
                <span>Transport Allowance</span>
                <span className="font-medium">
                  {formatMoney(structure.transport_allowance)}
                </span>
              </div>
            )}

            {Number(payslip.allowances_total) > 0 && !structure && (
              <div className="flex justify-between text-xs text-gray-700">
                <span>Total Allowances</span>
                <span className="font-medium">
                  {formatMoney(payslip.allowances_total)}
                </span>
              </div>
            )}

            {structure && Number(structure.other_allowances) > 0 && (
              <div className="flex justify-between text-xs text-gray-700">
                <span>Other Allowances</span>
                <span className="font-medium">
                  {formatMoney(structure.other_allowances)}
                </span>
              </div>
            )}

            <div className="flex justify-between text-xs text-gray-700">
              <span>
                Overtime Pay ({Number(payslip.overtime_hours || 0)} hrs)
              </span>
              <span className="font-medium">
                {formatMoney(payslip.overtime_pay)}
              </span>
            </div>

            <div className="pt-2.5 border-t border-gray-200 flex justify-between text-sm font-bold text-gray-900">
              <span>Gross Earnings</span>
              <span>{formatMoney(payslip.gross_pay)}</span>
            </div>
          </div>

          {/* Deductions */}
          <div className="border border-gray-200 rounded-xl p-4 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700 pb-2 border-b border-gray-100">
              Deductions
            </h2>

            <div className="flex justify-between text-xs text-gray-700">
              <span>Income Tax (PAYE)</span>
              <span className="font-medium">
                {formatMoney(payslip.tax_deduction)}
              </span>
            </div>

            <div className="flex justify-between text-xs text-gray-700">
              <span>
                Unpaid Leave ({Number(payslip.unpaid_leave_days || 0)} days)
              </span>
              <span className="font-medium">
                {formatMoney(payslip.unpaid_leave_deduction)}
              </span>
            </div>

            <div className="flex justify-between text-xs text-gray-700">
              <span>Pension &amp; Other Deductions</span>
              <span className="font-medium">
                {formatMoney(payslip.other_deductions)}
              </span>
            </div>

            <div className="pt-2.5 border-t border-gray-200 flex justify-between text-sm font-bold text-amber-700">
              <span>Total Deductions</span>
              <span>−{formatMoney(totalDeductions)}</span>
            </div>
          </div>
        </div>

        {/* Net Pay Banner */}
        <div className="bg-teal-700 text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-teal-100 font-semibold">
              Net Take-Home Pay
            </p>
            {payslip.notes && (
              <p className="text-xs text-teal-100 mt-0.5">{payslip.notes}</p>
            )}
          </div>
          <p className="text-3xl font-bold">{formatMoney(payslip.net_pay)}</p>
        </div>
      </div>
    </div>
  )
}

export default function PayslipDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading payslip statement...
        </div>
      }
    >
      <PayslipDetailContent paramsPromise={params} />
    </Suspense>
  )
}