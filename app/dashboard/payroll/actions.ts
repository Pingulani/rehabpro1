'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

function roundMoney(value: number) {
  return Math.round((Number(value) || 0) * 100) / 100
}

export async function saveSalaryStructure(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
    redirect('/dashboard/payroll?error=No+organization+linked+to+your+account')
  }

  if (profile.role !== 'centre_admin') {
    redirect(
      '/dashboard/payroll?error=Only+Centre+Admins+can+configure+salary+structures'
    )
  }

  const staffId = (formData.get('staffId') as string)?.trim()
  const payFrequency =
    formData.get('payFrequency') === 'biweekly' ? 'biweekly' : 'monthly'
  const baseSalary = Math.max(0, Number(formData.get('baseSalary') || 0))
  const housingAllowance = Math.max(
    0,
    Number(formData.get('housingAllowance') || 0)
  )
  const transportAllowance = Math.max(
    0,
    Number(formData.get('transportAllowance') || 0)
  )
  const otherAllowances = Math.max(
    0,
    Number(formData.get('otherAllowances') || 0)
  )
  const taxRatePct = Math.min(
    100,
    Math.max(0, Number(formData.get('taxRatePct') || 0))
  )
  const pensionDeduction = Math.max(
    0,
    Number(formData.get('pensionDeduction') || 0)
  )
  const otherDeductions = Math.max(
    0,
    Number(formData.get('otherDeductions') || 0)
  )
  const overtimeHourlyRate = Math.max(
    0,
    Number(formData.get('overtimeHourlyRate') || 0)
  )
  const bankName = (formData.get('bankName') as string)?.trim() || null
  const bankAccountNumber =
    (formData.get('bankAccountNumber') as string)?.trim() || null

  if (!staffId) {
    redirect('/dashboard/payroll?error=Please+select+a+staff+member')
  }

  const { error } = await supabase.from('staff_salary_structures').upsert(
    {
      organization_id: profile.organization_id,
      staff_id: staffId,
      pay_frequency: payFrequency,
      base_salary: roundMoney(baseSalary),
      housing_allowance: roundMoney(housingAllowance),
      transport_allowance: roundMoney(transportAllowance),
      other_allowances: roundMoney(otherAllowances),
      tax_rate_pct: roundMoney(taxRatePct),
      pension_deduction: roundMoney(pensionDeduction),
      other_deductions: roundMoney(otherDeductions),
      overtime_hourly_rate: roundMoney(overtimeHourlyRate),
      bank_name: bankName,
      bank_account_number: bankAccountNumber,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'organization_id,staff_id' }
  )

  if (error) {
    redirect(`/dashboard/payroll?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/payroll')
  redirect('/dashboard/payroll?success=Staff+salary+structure+saved')
}

export async function generatePayrollRun(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
    redirect('/dashboard/payroll?error=No+organization+linked+to+your+account')
  }

  if (profile.role !== 'centre_admin') {
    redirect(
      '/dashboard/payroll?error=Only+Centre+Admins+can+generate+payroll+runs'
    )
  }

  const payPeriod = (formData.get('payPeriod') as string)?.trim()
  const periodStart = (formData.get('periodStart') as string)?.trim()
  const periodEnd = (formData.get('periodEnd') as string)?.trim()

  if (!payPeriod || !periodStart || !periodEnd) {
    redirect(
      '/dashboard/payroll?error=Pay+period+label,+start+date,+and+end+date+are+required'
    )
  }

  if (periodEnd < periodStart) {
    redirect(
      '/dashboard/payroll?error=Period+end+date+cannot+be+before+start+date'
    )
  }

  // Fetch active staff, salary structures, approved unpaid leaves, and activity logs
  const [
    { data: activeStaff },
    { data: structures },
    { data: leaveRows },
    { data: activityRows },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('organization_id', profile.organization_id)
      .eq('status', 'active'),
    supabase
      .from('staff_salary_structures')
      .select('*')
      .eq('organization_id', profile.organization_id),
    supabase
      .from('leave_requests')
      .select('*')
      .eq('organization_id', profile.organization_id)
      .eq('status', 'approved')
      .lte('start_date', periodEnd)
      .gte('end_date', periodStart),
    supabase
      .from('staff_activity_logs')
      .select('*')
      .eq('organization_id', profile.organization_id),
  ])

  const structureList = structures || []
  if (structureList.length === 0) {
    redirect(
      '/dashboard/payroll?error=Configure+at+least+one+staff+salary+structure+before+running+payroll'
    )
  }

  const activeIds = new Set((activeStaff || []).map((s) => s.id))
  const eligibleStructures = structureList.filter((s) =>
    activeIds.has(s.staff_id)
  )

  if (eligibleStructures.length === 0) {
    redirect(
      '/dashboard/payroll?error=No+active+staff+with+configured+salary+structures+found'
    )
  }

  // Create or update the payroll run header first
  const { data: runRecord, error: runError } = await supabase
    .from('payroll_runs')
    .upsert(
      {
        organization_id: profile.organization_id,
        pay_period: payPeriod,
        period_start: periodStart,
        period_end: periodEnd,
        status: 'draft',
        created_by: user.id,
      },
      { onConflict: 'organization_id,pay_period' }
    )
    .select('id')
    .single()

  if (runError || !runRecord) {
    redirect(
      `/dashboard/payroll?error=${encodeURIComponent(
        runError?.message || 'Could not create payroll run'
      )}`
    )
  }

  let totalGross = 0
  let totalDeductions = 0
  let totalNet = 0

  const payslipPayloads = eligibleStructures.map((st) => {
    const baseSalary = Number(st.base_salary || 0)
    const allowancesTotal = roundMoney(
      Number(st.housing_allowance || 0) +
        Number(st.transport_allowance || 0) +
        Number(st.other_allowances || 0)
    )

    // 1. Unpaid leave days in this pay period
    const unpaidLeaveDays = (leaveRows || [])
      .filter(
        (lr: Record<string, unknown>) =>
          lr.staff_id === st.staff_id &&
          String(lr.leave_type || '').toLowerCase() === 'unpaid'
      )
      .reduce(
        (sum: number, lr: Record<string, unknown>) =>
          sum + Number(lr.total_days ?? lr.days_count ?? 0),
        0
      )

    const workingDaysInPeriod = st.pay_frequency === 'biweekly' ? 10 : 22
    const dailyRate =
      workingDaysInPeriod > 0 ? baseSalary / workingDaysInPeriod : 0
    const unpaidLeaveDeduction = roundMoney(dailyRate * unpaidLeaveDays)

    // 2. Overtime hours from staff_activity_logs in this pay period
    const staffLogsInPeriod = (activityRows || []).filter(
      (log: Record<string, unknown>) => {
        if (log.staff_id !== st.staff_id) return false
        const rawDate = String(
          log.log_date ?? log.activity_date ?? log.created_at ?? ''
        ).slice(0, 10)
        if (!rawDate) return false
        return rawDate >= periodStart && rawDate <= periodEnd
      }
    )

    let explicitOvertimeHours = 0
    let totalLoggedHours = 0

    for (const log of staffLogsInPeriod) {
      const hrs = Number(
        (log as Record<string, unknown>).hours_logged ??
          (log as Record<string, unknown>).hours ??
          0
      )
      totalLoggedHours += hrs
      const activityType = String(
        (log as Record<string, unknown>).activity_type ?? ''
      ).toLowerCase()
      if (activityType.includes('overtime')) {
        explicitOvertimeHours += hrs
      }
    }

    const standardHours = st.pay_frequency === 'biweekly' ? 80 : 160
    const excessHours = Math.max(0, totalLoggedHours - standardHours)
    const overtimeHours = roundMoney(
      Math.max(explicitOvertimeHours, excessHours)
    )
    const overtimePay = roundMoney(
      overtimeHours * Number(st.overtime_hourly_rate || 0)
    )

    // 3. Gross, Taxes, Deductions, Net
    const grossPay = roundMoney(baseSalary + allowancesTotal + overtimePay)
    const taxableBase = Math.max(0, grossPay - unpaidLeaveDeduction)
    const taxDeduction = roundMoney(
      taxableBase * (Number(st.tax_rate_pct || 0) / 100)
    )
    const fixedDeductions = roundMoney(
      Number(st.pension_deduction || 0) + Number(st.other_deductions || 0)
    )

    const allDeductions = roundMoney(
      unpaidLeaveDeduction + taxDeduction + fixedDeductions
    )
    const netPay = roundMoney(Math.max(0, grossPay - allDeductions))

    totalGross = roundMoney(totalGross + grossPay)
    totalDeductions = roundMoney(totalDeductions + allDeductions)
    totalNet = roundMoney(totalNet + netPay)

    const notesParts: string[] = []
    if (overtimeHours > 0) {
      notesParts.push(`${overtimeHours}h overtime included`)
    }
    if (unpaidLeaveDays > 0) {
      notesParts.push(`${unpaidLeaveDays}d unpaid leave deducted`)
    }

    return {
      organization_id: profile.organization_id,
      payroll_run_id: runRecord.id,
      staff_id: st.staff_id,
      pay_period: payPeriod,
      base_salary: baseSalary,
      allowances_total: allowancesTotal,
      overtime_hours: overtimeHours,
      overtime_pay: overtimePay,
      unpaid_leave_days: unpaidLeaveDays,
      unpaid_leave_deduction: unpaidLeaveDeduction,
      tax_deduction: taxDeduction,
      other_deductions: fixedDeductions,
      gross_pay: grossPay,
      net_pay: netPay,
      payment_status: 'pending',
      notes: notesParts.length > 0 ? notesParts.join(' · ') : null,
    }
  })

  const { error: payslipError } = await supabase
    .from('payslips')
    .upsert(payslipPayloads, { onConflict: 'payroll_run_id,staff_id' })

  if (payslipError) {
    redirect(
      `/dashboard/payroll?error=${encodeURIComponent(payslipError.message)}`
    )
  }

  await supabase
    .from('payroll_runs')
    .update({
      total_gross: totalGross,
      total_deductions: totalDeductions,
      total_net: totalNet,
    })
    .eq('id', runRecord.id)

  revalidatePath('/dashboard/payroll')
  redirect(
    `/dashboard/payroll?run=${runRecord.id}&success=${encodeURIComponent(
      `Generated ${payslipPayloads.length} payslip(s) for ${payPeriod}.`
    )}`
  )
}

export async function updatePayrollRunStatus(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'centre_admin') {
    redirect(
      '/dashboard/payroll?error=Only+Centre+Admins+can+finalize+or+pay+payroll+runs'
    )
  }

  const runId = (formData.get('runId') as string)?.trim()
  const status = (formData.get('status') as string)?.trim()

  if (!runId || !['draft', 'finalized', 'paid'].includes(status)) {
    redirect('/dashboard/payroll?error=Invalid+payroll+status')
  }

  const updateData: Record<string, unknown> = { status }
  if (status === 'finalized' || status === 'paid') {
    updateData.finalized_at = new Date().toISOString()
  }

  const { error } = await supabase
    .from('payroll_runs')
    .update(updateData)
    .eq('id', runId)

  if (error) {
    redirect(`/dashboard/payroll?error=${encodeURIComponent(error.message)}`)
  }

  if (status === 'paid') {
    await supabase
      .from('payslips')
      .update({ payment_status: 'paid' })
      .eq('payroll_run_id', runId)
  }

  revalidatePath('/dashboard/payroll')
  redirect(
    `/dashboard/payroll?run=${runId}&success=${encodeURIComponent(
      `Payroll run marked as ${status}.`
    )}`
  )
}

export async function togglePayslipPaid(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'centre_admin') {
    redirect(
      '/dashboard/payroll?error=Only+Centre+Admins+can+update+payment+status'
    )
  }

  const payslipId = (formData.get('payslipId') as string)?.trim()
  const nextStatus =
    formData.get('nextStatus') === 'paid' ? 'paid' : 'pending'
  const runId = (formData.get('runId') as string)?.trim()

  if (!payslipId) return

  const { error } = await supabase
    .from('payslips')
    .update({ payment_status: nextStatus })
    .eq('id', payslipId)

  if (error) {
    redirect(`/dashboard/payroll?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/payroll')
  redirect(
    `/dashboard/payroll${runId ? `?run=${runId}&` : '?'}success=${encodeURIComponent(
      `Payslip marked as ${nextStatus}.`
    )}`
  )
}