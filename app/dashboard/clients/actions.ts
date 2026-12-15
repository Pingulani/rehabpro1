'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

export async function createClientRecord(formData: FormData) {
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
    !profile?.organization_id ||
    profile.status !== 'active' ||
    !['centre_admin', 'therapist'].includes(profile.role)
  ) {
    redirect('/dashboard/clients?error=An+active+clinical+profile+is+required')
  }

  const fullName = (formData.get('fullName') as string)?.trim()
  const dateOfBirth = (formData.get('dateOfBirth') as string) || null
  const gender = (formData.get('gender') as string) || null
  const therapyCategory =
    (formData.get('therapyCategory') as string) || 'Physical Therapy'
  const primaryDiagnosis =
    (formData.get('primaryDiagnosis') as string)?.trim() || null
  const guardianName = (formData.get('guardianName') as string)?.trim() || null
  const guardianPhone =
    (formData.get('guardianPhone') as string)?.trim() || null
  const guardianEmail =
    (formData.get('guardianEmail') as string)?.trim() || null
  const clinicalSummary =
    (formData.get('clinicalSummary') as string)?.trim() || null

  const randomDigits = Math.floor(100000 + Math.random() * 900000)
  const clientCode = `CL-${randomDigits}`

  const { data: created, error } = await supabase
    .from('clients')
    .insert({
      organization_id: profile.organization_id,
      client_code: clientCode,
      full_name: fullName,
      date_of_birth: dateOfBirth,
      gender,
      therapy_category: therapyCategory,
      primary_diagnosis: primaryDiagnosis,
      guardian_name: guardianName,
      guardian_phone: guardianPhone,
      guardian_email: guardianEmail,
      clinical_summary: clinicalSummary,
      assigned_therapist_id: user.id,
      created_by: user.id,
    })
    .select('id')
    .single()

  if (error || !created) {
    redirect(
      `/dashboard/clients?new=1&error=${encodeURIComponent(
        error?.message || 'Failed to register client'
      )}`
    )
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/clients')
  redirect(`/dashboard/clients/${created.id}`)
}

export async function updateClientStatus(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()
  const clientId = (formData.get('clientId') as string)?.trim()
  const status = (formData.get('status') as string)?.trim()

  if (
    !profile?.organization_id ||
    profile.status !== 'active' ||
    !['centre_admin', 'therapist'].includes(profile.role) ||
    !clientId ||
    !['active', 'on_hold', 'discharged'].includes(status)
  ) {
    redirect('/dashboard/clients?error=You+are+not+authorized+to+update+this+client')
  }

  const { data, error } = await supabase
    .from('clients')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', clientId)
    .eq('organization_id', profile.organization_id)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/clients/${clientId}?error=${encodeURIComponent(
        error?.message || 'Client was not found in your centre'
      )}`
    )
  }

  revalidatePath('/dashboard/clients')
  revalidatePath(`/dashboard/clients/${clientId}`)
}

export async function addClientAssessment(formData: FormData) {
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

  const clientId = (formData.get('clientId') as string)?.trim()
  const category = (formData.get('category') as string) || 'Initial Intake'
  const title = (formData.get('title') as string)?.trim()
  const assessmentDate =
    (formData.get('assessmentDate') as string) ||
    new Date().toISOString().split('T')[0]
  const clinicalNotes =
    (formData.get('clinicalNotes') as string)?.trim() || null
  const attachmentName =
    (formData.get('attachmentName') as string)?.trim() || null
  const attachmentPath =
    (formData.get('attachmentPath') as string)?.trim() || null
  const sharedWithGuardian = formData.get('sharedWithGuardian') === 'on'

  const categories = [
    'Initial Intake',
    'Functional Evaluation',
    'Speech & Communication',
    'Occupational Assessment',
    'Progress Review',
    'Discharge Summary',
  ]

  if (
    !profile?.organization_id ||
    profile.status !== 'active' ||
    !['centre_admin', 'therapist'].includes(profile.role) ||
    !clientId ||
    !title ||
    title.length > 160 ||
    !categories.includes(category) ||
    (clinicalNotes && clinicalNotes.length > 5000) ||
    (attachmentPath &&
      !attachmentPath.startsWith(`${profile.organization_id}/${clientId}/`))
  ) {
    redirect(`/dashboard/clients/${clientId}?error=Missing+required+fields`)
  }

  const { data: client, error: clientError } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('organization_id', profile.organization_id)
    .maybeSingle()

  if (clientError || !client) {
    redirect(`/dashboard/clients?error=Client+was+not+found+in+your+centre`)
  }

  const { error } = await supabase.from('client_assessments').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    recorded_by: user.id,
    assessment_date: assessmentDate,
    category,
    title,
    clinical_notes: clinicalNotes,
    attachment_name: attachmentName,
    attachment_path: attachmentPath,
    shared_with_guardian: sharedWithGuardian,
  })

  if (error) {
    redirect(
      `/dashboard/clients/${clientId}?error=${encodeURIComponent(error.message)}`
    )
  }

  revalidatePath('/dashboard')
  revalidatePath(`/dashboard/clients/${clientId}`)
  redirect(`/dashboard/clients/${clientId}`)
}

export async function toggleAssessmentSharing(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()
  const assessmentId = (formData.get('assessmentId') as string)?.trim()
  const clientId = (formData.get('clientId') as string)?.trim()
  const nextShared = formData.get('nextShared') === 'true'

  if (
    !profile?.organization_id ||
    profile.status !== 'active' ||
    !['centre_admin', 'therapist'].includes(profile.role) ||
    !assessmentId ||
    !clientId
  ) {
    redirect('/dashboard/clients?error=You+are+not+authorized+to+change+sharing+approval')
  }

  const { data, error } = await supabase
    .from('client_assessments')
    .update({ shared_with_guardian: nextShared })
    .eq('id', assessmentId)
    .eq('client_id', clientId)
    .eq('organization_id', profile.organization_id)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/clients/${clientId}?error=${encodeURIComponent(
        error?.message || 'Assessment was not found in your centre'
      )}`
    )
  }

  revalidatePath(`/dashboard/clients/${clientId}`)
}