'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createAdminClient } from '../../../utils/supabase/admin'
import { createClient } from '../../../utils/supabase/server'

async function getActiveStaffContext() {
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

  if (error || !profile?.organization_id || profile.status !== 'active') {
    redirect('/login?error=Your+active+staff+profile+could+not+be+verified')
  }

  return { supabase, user, profile }
}

async function getCentreAdminContext() {
  const context = await getActiveStaffContext()
  if (context.profile.role !== 'centre_admin') {
    redirect('/dashboard/staff?error=Only+Centre+Admins+can+perform+this+action')
  }
  return context
}

export async function createStaffAccount(formData: FormData) {
  const { supabase, profile } = await getCentreAdminContext()
  const { data: organization, error: organizationError } = await supabase
    .from('organizations')
    .select('max_users, subscription_plan')
    .eq('id', profile.organization_id)
    .single()
  if (organizationError) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(organizationError.message)}`
    )
  }

  const maxUsers = organization?.max_users ?? 5

  // Enforce subscription plan seat limit across active staff + pending invites
  const [
    { count: activeStaffCount, error: activeStaffError },
    { count: pendingInviteCount, error: pendingInviteError },
  ] = await Promise.all([
      supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', profile.organization_id)
        .eq('status', 'active'),
      supabase
        .from('staff_invitations')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', profile.organization_id)
        .eq('status', 'pending'),
    ])

  if (activeStaffError || pendingInviteError) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        activeStaffError?.message ||
          pendingInviteError?.message ||
          'Unable to verify staff seat usage'
      )}`
    )
  }

  const totalSeatsUsed = (activeStaffCount ?? 0) + (pendingInviteCount ?? 0)
  if (totalSeatsUsed >= maxUsers) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        `Your ${organization?.subscription_plan || 'Basic'} plan supports up to ${maxUsers} staff accounts. Upgrade your plan to onboard more staff.`
      )}`
    )
  }

  const fullName = String(formData.get('fullName') ?? '').trim()
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const role = String(formData.get('role') ?? '')
  const temporaryPassword = String(formData.get('temporaryPassword') ?? '')
  const jobTitle =
    String(formData.get('jobTitle') ?? '').trim() || 'Rehabilitation Clinician'
  const department =
    String(formData.get('department') ?? '').trim() || 'Clinical Services'
  const employmentType =
    String(formData.get('employmentType') ?? '').trim() || 'Full-Time'
  const phone = String(formData.get('phone') ?? '').trim() || null
  const hireDate =
    String(formData.get('hireDate') ?? '').trim() ||
    new Date().toISOString().split('T')[0]

  if (
    fullName.length < 2 ||
    fullName.length > 120 ||
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !['therapist', 'finance', 'hr', 'receptionist'].includes(role) ||
    temporaryPassword.length < 6 ||
    temporaryPassword.length > 128 ||
    jobTitle.length > 120 ||
    department.length > 120 ||
    (phone && phone.length > 40) ||
    !['Full-Time', 'Part-Time', 'Contract'].includes(employmentType) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(hireDate)
  ) {
    redirect('/dashboard/staff?error=Please+check+the+account+details')
  }

  let admin
  try {
    admin = createAdminClient()
  } catch (error) {
    console.error('Unable to initialize the Supabase admin client:', error)
    redirect(
      '/dashboard/staff?error=Staff+account+creation+is+not+configured'
    )
  }

  const { data: authData, error: accountError } =
    await admin.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        organization_id: profile.organization_id,
        role,
        signup_type: 'staff_account',
      },
      app_metadata: { force_password_change: true },
    })

  if (accountError || !authData.user) {
    const message = accountError?.message.toLowerCase().includes('already')
      ? 'An account with this email already exists'
      : accountError?.message || 'Unable to create the account'
    console.error('Unable to create the staff Auth account:', accountError)
    redirect(`/dashboard/staff?error=${encodeURIComponent(message)}`)
  }

  const { error: profileError } = await admin.from('profiles').upsert(
    {
      id: authData.user.id,
      organization_id: profile.organization_id,
      email,
      full_name: fullName,
      role,
      status: 'active',
      job_title: jobTitle,
      department,
      employment_type: employmentType,
      phone,
      hire_date: hireDate,
    },
    { onConflict: 'id' }
  )

  if (profileError) {
    console.error('Unable to create the staff profile:', profileError)
    const { error: cleanupError } = await admin.auth.admin.deleteUser(
      authData.user.id
    )
    if (cleanupError) {
      console.error(
        'Unable to remove the Auth account after profile creation failed:',
        cleanupError
      )
    }
    redirect(
      '/dashboard/staff?error=The+account+could+not+be+linked+to+your+centre'
    )
  }

  revalidatePath('/dashboard/staff')
  redirect(
    `/dashboard/staff?success=${encodeURIComponent(
      `${fullName}'s ${role.replace('_', ' ')} account is ready. Share the temporary password securely; they must change it at first sign-in.`
    )}`
  )
}

export async function revokeStaffInvitation(formData: FormData) {
  const { supabase, profile } = await getCentreAdminContext()
  const invitationId = (formData.get('invitationId') as string)?.trim()
  if (!invitationId) {
    redirect('/dashboard/staff?error=Invitation+is+required')
  }

  const { data, error } = await supabase
    .from('staff_invitations')
    .update({ status: 'revoked' })
    .eq('id', invitationId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        error?.message || 'Pending invitation was not found'
      )}`
    )
  }

  revalidatePath('/dashboard/staff')
}

export async function offboardStaffMember(formData: FormData) {
  const { supabase, user, profile } = await getCentreAdminContext()
  const staffId = (formData.get('staffId') as string)?.trim()
  if (!staffId) {
    redirect('/dashboard/staff?error=Staff+member+is+required')
  }

  if (staffId === user.id) {
    redirect(
      '/dashboard/staff?error=You+cannot+offboard+your+own+active+Centre+Admin+account'
    )
  }

  const todayIso = new Date().toISOString().split('T')[0]

  const { data, error } = await supabase
    .from('profiles')
    .update({
      status: 'offboarded',
      offboarded_date: todayIso,
    })
    .eq('id', staffId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'active')
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        error?.message || 'Active staff member was not found in your centre'
      )}`
    )
  }

  revalidatePath('/dashboard/staff')
  redirect(
    '/dashboard/staff?success=Staff+member+offboarded+and+workspace+access+revoked'
  )
}

export async function reactivateStaffMember(formData: FormData) {
  const { supabase, profile } = await getCentreAdminContext()
  const staffId = (formData.get('staffId') as string)?.trim()
  if (!staffId) {
    redirect('/dashboard/staff?error=Staff+member+is+required')
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      status: 'active',
      offboarded_date: null,
    })
    .eq('id', staffId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'offboarded')
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        error?.message || 'Offboarded staff member was not found'
      )}`
    )
  }

  revalidatePath('/dashboard/staff')
  redirect('/dashboard/staff?success=Staff+member+access+restored')
}

export async function addStaffCertification(formData: FormData) {
  const { supabase, profile } = await getCentreAdminContext()

  const staffId = (formData.get('staffId') as string)?.trim()
  const credentialType =
    (formData.get('credentialType') as string)?.trim() || 'Clinical License'
  const title = (formData.get('title') as string)?.trim()
  const referenceNumber =
    (formData.get('referenceNumber') as string)?.trim() || null
  const issueDate = (formData.get('issueDate') as string)?.trim() || null
  const expiryDate = (formData.get('expiryDate') as string)?.trim() || null

  if (!staffId || !title || title.length > 160) {
    redirect(
      '/dashboard/staff?error=Please+select+a+staff+member+and+credential+title'
    )
  }

  const { data: staff } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', staffId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'active')
    .maybeSingle()
  if (!staff) {
    redirect('/dashboard/staff?error=Select+an+active+staff+member+from+your+centre')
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
  const { supabase, user, profile } = await getActiveStaffContext()

  const staffId = (formData.get('staffId') as string)?.trim() || user.id
  const logDate =
    (formData.get('logDate') as string)?.trim() ||
    new Date().toISOString().split('T')[0]
  const activityCategory =
    (formData.get('activityCategory') as string)?.trim() ||
    'Direct Clinical Care'
  const taskSummary = (formData.get('taskSummary') as string)?.trim()
  const hoursWorked = Number(formData.get('hoursWorked'))
  const status = (formData.get('status') as string)?.trim() || 'completed'

  if (
    !taskSummary ||
    taskSummary.length > 1000 ||
    !Number.isFinite(hoursWorked) ||
    hoursWorked <= 0 ||
    hoursWorked > 24 ||
    !['pending', 'in_progress', 'completed'].includes(status)
  ) {
    redirect('/dashboard/staff?error=Task+description+is+required')
  }

  if (staffId !== user.id && profile.role !== 'centre_admin') {
    redirect('/dashboard/staff?error=You+can+only+log+your+own+activity')
  }

  const { data: targetStaff } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', staffId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'active')
    .maybeSingle()
  if (!targetStaff) {
    redirect('/dashboard/staff?error=Select+an+active+staff+member+from+your+centre')
  }

  const { error } = await supabase.from('staff_activity_logs').insert({
    organization_id: profile.organization_id,
    staff_id: staffId,
    log_date: logDate,
    activity_category: activityCategory,
    task_summary: taskSummary,
    hours_worked: hoursWorked,
    status,
  })

  if (error) {
    redirect(`/dashboard/staff?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/staff')
  redirect('/dashboard/staff?success=Working+hours+and+task+logged')
}

export async function completeActivityLog(formData: FormData) {
  const { supabase, user, profile } = await getActiveStaffContext()
  const logId = (formData.get('logId') as string)?.trim()
  if (!logId) {
    redirect('/dashboard/staff?error=Activity+log+is+required')
  }

  const { data: activity, error: activityError } = await supabase
    .from('staff_activity_logs')
    .select('staff_id')
    .eq('id', logId)
    .eq('organization_id', profile.organization_id)
    .maybeSingle()

  if (activityError || !activity) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        activityError?.message || 'Activity log was not found'
      )}`
    )
  }
  if (activity.staff_id !== user.id && profile.role !== 'centre_admin') {
    redirect('/dashboard/staff?error=You+can+only+complete+your+own+activity')
  }

  const { data, error } = await supabase
    .from('staff_activity_logs')
    .update({ status: 'completed' })
    .eq('id', logId)
    .eq('organization_id', profile.organization_id)
    .in('status', ['pending', 'in_progress'])
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/staff?error=${encodeURIComponent(
        error?.message || 'Pending activity log was not found'
      )}`
    )
  }

  revalidatePath('/dashboard/staff')
}

export async function saveEmployeeRecord(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: admin } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (
    !admin?.organization_id ||
    admin.status !== 'active' ||
    admin.role !== 'centre_admin'
  ) {
    redirect('/dashboard/staff?error=Only+active+Centre+Admins+can+manage+employee+records')
  }

  const staffId = (formData.get('staffId') as string)?.trim()
  const annualAllowance = Number(formData.get('annualLeaveAllowance'))
  const sickAllowance = Number(formData.get('sickLeaveAllowance'))
  if (
    !staffId ||
    !Number.isFinite(annualAllowance) ||
    annualAllowance < 0 ||
    annualAllowance > 365 ||
    !Number.isFinite(sickAllowance) ||
    sickAllowance < 0 ||
    sickAllowance > 365
  ) {
    redirect(
      `/dashboard/staff/${staffId}?error=Enter+valid+annual+and+sick+leave+allowances`
    )
  }

  const { data: staff } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', staffId)
    .eq('organization_id', admin.organization_id)
    .maybeSingle()

  if (!staff) {
    redirect('/dashboard/staff?error=Staff+member+not+found+in+your+centre')
  }

  const managerId = (formData.get('managerId') as string)?.trim() || null
  if (managerId) {
    const { data: manager } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', managerId)
      .eq('organization_id', admin.organization_id)
      .maybeSingle()

    if (!manager) {
      redirect(
        `/dashboard/staff/${staffId}?error=Select+a+manager+from+your+centre`
      )
    }
  }

  const record = {
    organization_id: admin.organization_id,
    staff_id: staffId,
    address: (formData.get('address') as string)?.trim() || null,
    emergency_contact_name:
      (formData.get('emergencyContactName') as string)?.trim() || null,
    emergency_contact_phone:
      (formData.get('emergencyContactPhone') as string)?.trim() || null,
    contract_end_date:
      (formData.get('contractEndDate') as string)?.trim() || null,
    manager_id: managerId,
    qualifications:
      (formData.get('qualifications') as string)?.trim() || null,
    professional_development_notes:
      (formData.get('professionalDevelopmentNotes') as string)?.trim() || null,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }

  const { error: recordError } = await supabase
    .from('employee_records')
    .upsert(record, { onConflict: 'staff_id' })

  if (recordError) {
    redirect(
      `/dashboard/staff/${staffId}?error=${encodeURIComponent(recordError.message)}`
    )
  }

  const { data: updatedProfile, error: allowanceError } = await supabase
    .from('profiles')
    .update({
      annual_leave_allowance: annualAllowance,
      sick_leave_allowance: sickAllowance,
    })
    .eq('id', staffId)
    .eq('organization_id', admin.organization_id)
    .select('id')
    .maybeSingle()

  if (allowanceError || !updatedProfile) {
    redirect(
      `/dashboard/staff/${staffId}?error=${encodeURIComponent(
        `Employee record saved, but leave allowances were not updated: ${
          allowanceError?.message || 'staff profile could not be updated'
        }`
      )}`
    )
  }

  revalidatePath('/dashboard/staff')
  revalidatePath(`/dashboard/staff/${staffId}`)
  revalidatePath('/dashboard/leave')
  redirect(`/dashboard/staff/${staffId}?success=Employee+record+saved`)
}