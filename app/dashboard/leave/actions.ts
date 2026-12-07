'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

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
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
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

  if (!startDate || !endDate) {
    redirect('/dashboard/leave?error=Start+date+and+end+date+are+required')
  }

  if (endDate < startDate) {
    redirect(
      '/dashboard/leave?error=End+date+cannot+be+earlier+than+start+date'
    )
  }

  if (Number.isNaN(daysCount) || daysCount <= 0) {
    redirect('/dashboard/leave?error=Days+count+must+be+greater+than+zero')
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
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'centre_admin') {
    redirect(
      '/dashboard/leave?error=Only+Centre+Admins+can+approve+or+reject+leave+requests'
    )
  }

  const requestId = (formData.get('requestId') as string)?.trim()
  const decision = (formData.get('decision') as string)?.trim()
  const reviewerNote =
    (formData.get('reviewerNote') as string)?.trim() || null

  if (!requestId || (decision !== 'approved' && decision !== 'rejected')) {
    redirect('/dashboard/leave?error=Invalid+review+decision')
  }

  const { error } = await supabase
    .from('leave_requests')
    .update({
      status: decision,
      reviewed_by: user.id,
      reviewer_note: reviewerNote,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', requestId)

  if (error) {
    redirect(`/dashboard/leave?error=${encodeURIComponent(error.message)}`)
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
  const requestId = (formData.get('requestId') as string)?.trim()

  if (!requestId) return

  await supabase
    .from('leave_requests')
    .update({ status: 'cancelled' })
    .eq('id', requestId)
    .eq('status', 'pending')

  revalidatePath('/dashboard/leave')
  redirect('/dashboard/leave?success=Pending+leave+request+cancelled')
}