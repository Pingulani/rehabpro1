'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

async function getCentreAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (
    error ||
    !profile?.organization_id ||
    profile.status !== 'active' ||
    profile.role !== 'centre_admin'
  ) {
    redirect('/dashboard/payroll?error=Only+active+Centre+Admins+can+manage+payroll')
  }

  return { supabase, profile }
}

function parseMoney(value: FormDataEntryValue | null) {
  if (typeof value !== 'string' || !/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) {
    return null
  }
  return Number(value)
}

export async function saveMonthlyPayrollDraft(formData: FormData) {
  const { supabase } = await getCentreAdmin()
  const month = String(formData.get('month') || '')
  const staffIds = formData
    .getAll('staffId')
    .filter((value): value is string => typeof value === 'string')
  const basePays = formData.getAll('basePay').map(parseMoney)
  const allowances = formData.getAll('allowances').map(parseMoney)
  const deductions = formData.getAll('deductions').map(parseMoney)

  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    staffIds.length === 0 ||
    staffIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id)) ||
    basePays.length !== staffIds.length ||
    allowances.length !== staffIds.length ||
    deductions.length !== staffIds.length ||
    basePays.some((amount) => amount === null) ||
    allowances.some((amount) => amount === null) ||
    deductions.some((amount) => amount === null) ||
    basePays.some(
      (basePay, index) =>
        basePay === null ||
        allowances[index] === null ||
        deductions[index] === null ||
        basePay + (allowances[index] ?? 0) < (deductions[index] ?? 0)
    )
  ) {
    redirect(
      `/dashboard/payroll?month=${encodeURIComponent(month)}&error=Enter+valid+non-negative+amounts+and+ensure+deductions+do+not+exceed+gross+pay`
    )
  }

  const [year, monthNumber] = month.split('-').map(Number)
  const periodStart = `${month}-01`
  const periodEnd = new Date(Date.UTC(year, monthNumber, 0))
    .toISOString()
    .slice(0, 10)

  const { error } = await supabase.rpc('save_monthly_payroll_draft', {
    p_period_start: periodStart,
    p_period_end: periodEnd,
    p_staff_ids: staffIds,
    p_base_pays: basePays,
    p_allowances: allowances,
    p_deductions: deductions,
  })

  if (error) {
    redirect(
      `/dashboard/payroll?month=${encodeURIComponent(month)}&error=${encodeURIComponent(error.message)}`
    )
  }

  revalidatePath('/dashboard/payroll')
  redirect(
    `/dashboard/payroll?month=${encodeURIComponent(month)}&success=Draft+payroll+saved`
  )
}

export async function transitionMonthlyPayroll(formData: FormData) {
  const { supabase } = await getCentreAdmin()
  const runId = String(formData.get('payrollRunId') || '')
  const targetStatus = String(formData.get('targetStatus') || '')
  const month = String(formData.get('month') || '')

  if (
    !/^[0-9a-f-]{36}$/i.test(runId) ||
    !['approved', 'paid'].includes(targetStatus) ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
  ) {
    redirect('/dashboard/payroll?error=Invalid+payroll+status+request')
  }

  const { error } = await supabase.rpc('transition_monthly_payroll', {
    p_payroll_run_id: runId,
    p_target_status: targetStatus,
  })

  if (error) {
    redirect(
      `/dashboard/payroll?month=${encodeURIComponent(month)}&error=${encodeURIComponent(error.message)}`
    )
  }

  revalidatePath('/dashboard/payroll')
  redirect(
    `/dashboard/payroll?month=${encodeURIComponent(month)}&success=Payroll+${targetStatus}`
  )
}
