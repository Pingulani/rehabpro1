'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

const LEAVE_TYPES = [
  'Annual Leave',
  'Sick Leave',
  'Study / Conference Leave',
  'Maternity / Paternity Leave',
  'Compassionate Leave',
  'Unpaid Leave',
]

function isValidDate(value: string) {
  const parsed = Date.parse(value)
  return (
    Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === value
  )
}

export async function submitLeaveRequest(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id || profile.status !== 'active') {
    redirect('/dashboard/leave?error=No+organization+linked+to+your+account')
  }

  const requestedStaffId = (formData.get('staffId') as string)?.trim()
  const staffId =
    profile.role === 'centre_admin' && requestedStaffId
      ? requestedStaffId
      : user.id

  const leaveType =
    (formData.get('leaveType') as string)?.trim() || 'Annual Leave'
  const startDate = (formData.get('startDate') as string)?.trim()
  const endDate = (formData.get('endDate') as string)?.trim()
  const daysCount = Number(formData.get('daysCount') || 1)
  const reason = (formData.get('reason') as string)?.trim() || null

  if (!startDate || !endDate || !isValidDate(startDate) || !isValidDate(endDate)) {
    redirect('/dashboard/leave?error=Start+date+and+end+date+are+required')
  }
  if (
    !LEAVE_TYPES.includes(leaveType) ||
    (reason && reason.length > 1000)
  ) {
    redirect('/dashboard/leave?error=Select+a+valid+leave+type+and+reason')
  }

  if (endDate < startDate) {
    redirect(
      '/dashboard/leave?error=End+date+cannot+be+earlier+than+start+date'
    )
  }

  if (
    Number.isNaN(daysCount) ||
    daysCount <= 0 ||
    daysCount > 90 ||
    !Number.isInteger(daysCount * 2)
  ) {
    redirect('/dashboard/leave?error=Days+must+be+0.5+increments+between+0.5+and+90')
  }

  if (startDate.slice(0, 4) !== endDate.slice(0, 4)) {
    redirect('/dashboard/leave?error=Leave+requests+must+fall+within+one+calendar+year')
  }

  const { data: targetStaff, error: targetError } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', staffId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'active')
    .maybeSingle()
  if (targetError || !targetStaff) {
    redirect('/dashboard/leave?error=Choose+an+active+staff+member+from+your+centre')
  }

  const { error } = await supabase.from('leave_requests').insert({
    organization_id: profile.organization_id,
    staff_id: staffId,
    leave_type: leaveType,
    start_date: startDate,
    end_date: endDate,
    days_count: daysCount,
    reason,
    status: 'pending',
  })

  if (error) {
    redirect(`/dashboard/leave?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/leave')
  redirect(
    '/dashboard/leave?success=Leave+request+submitted+and+checked+for+schedule+conflicts'
  )
}

export async function reviewLeaveRequest(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (
    profile?.role !== 'centre_admin' ||
    profile.status !== 'active' ||
    !profile.organization_id
  ) {
    redirect(
      '/dashboard/leave?error=Only+Centre+Admins+can+approve+or+reject+leave+requests'
    )
  }

  const requestId = (formData.get('requestId') as string)?.trim()
  const decision = (formData.get('decision') as string)?.trim()
  const reviewerNote =
    (formData.get('reviewerNote') as string)?.trim() || null

  if (
    !requestId ||
    (decision !== 'approved' && decision !== 'rejected') ||
    (reviewerNote && reviewerNote.length > 1000)
  ) {
    redirect('/dashboard/leave?error=Invalid+review+decision')
  }

  const { error } = await supabase.rpc('review_leave_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_reviewer_note: reviewerNote,
  })

  if (error) {
    redirect(
      `/dashboard/leave?error=${encodeURIComponent(error.message)}`
    )
  }

  revalidatePath('/dashboard/leave')
  redirect(
    `/dashboard/leave?success=${encodeURIComponent(
      `Leave request marked as ${decision}.`
    )}`
  )
}

export async function cancelLeaveRequest(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const requestId = (formData.get('requestId') as string)?.trim()

  if (!requestId) {
    redirect('/dashboard/leave?error=Leave+request+is+required')
  }

  const { data: cancelled, error } = await supabase
    .from('leave_requests')
    .update({ status: 'cancelled' })
    .eq('id', requestId)
    .eq('staff_id', user.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()

  if (error) {
    redirect(`/dashboard/leave?error=${encodeURIComponent(error.message)}`)
  }
  if (!cancelled) {
    redirect(
      '/dashboard/leave?error=Only+your+own+pending+leave+requests+can+be+cancelled'
    )
  }

  revalidatePath('/dashboard/leave')
  redirect('/dashboard/leave?success=Pending+leave+request+cancelled')
}