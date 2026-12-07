'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

export async function inviteStaffMember(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role, organizations(max_users, subscription_plan)')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
    redirect('/dashboard/staff?error=No+organization+linked+to+your+account')
  }

  if (profile.role !== 'centre_admin') {
    redirect('/dashboard/staff?error=Only+Centre+Admins+can+onboard+new+staff')
  }

  const org = Array.isArray(profile.organizations)
    ? profile.organizations[0]
    : profile.organizations
  const maxUsers = org?.max_users ?? 5

  // Enforce subscription plan seat limit across active staff + pending invites
  const [{ count: activeStaffCount }, { count: pendingInviteCount }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'active'),
      supabase
        .from('staff_invitations')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending'),
    ])

  const totalSeatsUsed = (activeStaffCount ?? 0) + (pendingInviteCount ?? 0)
  if (totalSeatsUsed >= maxUsers) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        `Your ${org?.subscription_plan || 'Basic'} plan supports up to ${maxUsers} staff accounts. Upgrade your plan to onboard more staff.`
      )}`
    )
  }

  const fullName = (formData.get('fullName') as string)?.trim()
  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const role = (formData.get('role') as string)?.trim() || 'therapist'
  const jobTitle =
    (formData.get('jobTitle') as string)?.trim() || 'Rehabilitation Clinician'
  const department =
    (formData.get('department') as string)?.trim() || 'Clinical Services'
  const employmentType =
    (formData.get('employmentType') as string)?.trim() || 'Full-Time'
  const phone = (formData.get('phone') as string)?.trim() || null
  const hireDate =
    (formData.get('hireDate') as string)?.trim() ||
    new Date().toISOString().split('T')[0]

  if (!fullName || !email) {
    redirect('/dashboard/staff?error=Full+name+and+email+are+required')
  }

  const { error } = await supabase.from('staff_invitations').insert({
    organization_id: profile.organization_id,
    email,
    full_name: fullName,
    role,
    job_title: jobTitle,
    department,
    employment_type: employmentType,
    phone,
    hire_date: hireDate,
    status: 'pending',
    invited_by: user.id,
  })

  if (error) {
    redirect(`/dashboard/staff?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/staff')
  redirect(
    `/dashboard/staff?success=${encodeURIComponent(
      `Onboarding profile created for ${fullName}. They can now sign up at /login using ${email}.`
    )}`
  )
}

export async function revokeStaffInvitation(formData: FormData) {
  const supabase = await createClient()
  const invitationId = formData.get('invitationId') as string

  if (!invitationId) return

  await supabase
    .from('staff_invitations')
    .update({ status: 'revoked' })
    .eq('id', invitationId)

  revalidatePath('/dashboard/staff')
}

export async function offboardStaffMember(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const staffId = formData.get('staffId') as string
  if (!staffId) return

  if (staffId === user.id) {
    redirect(
      '/dashboard/staff?error=You+cannot+offboard+your+own+active+Centre+Admin+account'
    )
  }

  const todayIso = new Date().toISOString().split('T')[0]

  const { error } = await supabase
    .from('profiles')
    .update({
      status: 'offboarded',
      offboarded_date: todayIso,
    })
    .eq('id', staffId)

  if (error) {
    redirect(`/dashboard/staff?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/staff')
  redirect(
    '/dashboard/staff?success=Staff+member+offboarded+and+workspace+access+revoked'
  )
}

export async function reactivateStaffMember(formData: FormData) {
  const supabase = await createClient()
  const staffId = formData.get('staffId') as string

  if (!staffId) return

  await supabase
    .from('profiles')
    .update({
      status: 'active',
      offboarded_date: null,
    })
    .eq('id', staffId)

  revalidatePath('/dashboard/staff')
  redirect('/dashboard/staff?success=Staff+member+access+restored')
}

export async function addStaffCertification(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', user.id)
    .single()

  const staffId = (formData.get('staffId') as string)?.trim()
  const credentialType =
    (formData.get('credentialType') as string)?.trim() || 'Clinical License'
  const title = (formData.get('title') as string)?.trim()
  const referenceNumber =
    (formData.get('referenceNumber') as string)?.trim() || null
  const issueDate = (formData.get('issueDate') as string)?.trim() || null
  const expiryDate = (formData.get('expiryDate') as string)?.trim() || null

  if (!profile?.organization_id || !staffId || !title) {
    redirect(
      '/dashboard/staff?error=Please+select+a+staff+member+and+credential+title'
    )
  }

  const todayIso = new Date().toISOString().split('T')[0]
  const status = expiryDate && expiryDate < todayIso ? 'expired' : 'valid'

  const { error } = await supabase.from('staff_certifications').insert({
    organization_id: profile.organization_id,
    staff_id: staffId,
    credential_type: credentialType,
    title,
    reference_number: referenceNumber,
    issue_date: issueDate,
    expiry_date: expiryDate,
    status,
  })

  if (error) {
    redirect(`/dashboard/staff?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/staff')
  redirect('/dashboard/staff?success=Contract+or+certification+recorded')
}

export async function logStaffActivity(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', user.id)
    .single()

  const staffId = (formData.get('staffId') as string)?.trim() || user.id
  const logDate =
    (formData.get('logDate') as string)?.trim() ||
    new Date().toISOString().split('T')[0]
  const activityCategory =
    (formData.get('activityCategory') as string)?.trim() ||
    'Direct Clinical Care'
  const taskSummary = (formData.get('taskSummary') as string)?.trim()
  const hoursWorked = Number(formData.get('hoursWorked') || 1)
  const status = (formData.get('status') as string)?.trim() || 'completed'

  if (!profile?.organization_id || !taskSummary) {
    redirect('/dashboard/staff?error=Task+description+is+required')
  }

  const { error } = await supabase.from('staff_activity_logs').insert({
    organization_id: profile.organization_id,
    staff_id: staffId,
    log_date: logDate,
    activity_category: activityCategory,
    task_summary: taskSummary,
    hours_worked: hoursWorked > 0 && hoursWorked <= 24 ? hoursWorked : 1,
    status,
  })

  if (error) {
    redirect(`/dashboard/staff?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/staff')
  redirect('/dashboard/staff?success=Working+hours+and+task+logged')
}

export async function completeActivityLog(formData: FormData) {
  const supabase = await createClient()
  const logId = formData.get('logId') as string

  if (!logId) return

  await supabase
    .from('staff_activity_logs')
    .update({ status: 'completed' })
    .eq('id', logId)

  revalidatePath('/dashboard/staff')
}