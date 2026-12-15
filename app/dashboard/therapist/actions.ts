'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

async function getTherapistProfile() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (
    error ||
    !profile?.organization_id ||
    profile.status !== 'active' ||
    profile.role !== 'therapist'
  ) {
    redirect('/dashboard/therapist?error=Therapist+access+is+required')
  }

  return { supabase, user, profile }
}

export async function registerTherapistPatient(formData: FormData) {
  const { supabase, user, profile } = await getTherapistProfile()
  const fullName = String(formData.get('fullName') || '').trim()
  const dateOfBirth = String(formData.get('dateOfBirth') || '').trim() || null
  const gender = String(formData.get('gender') || '').trim() || null
  const therapyCategory =
    String(formData.get('therapyCategory') || '').trim() || 'Physical Therapy'
  const primaryDiagnosis =
    String(formData.get('primaryDiagnosis') || '').trim() || null
  const guardianName =
    String(formData.get('guardianName') || '').trim() || null
  const guardianPhone =
    String(formData.get('guardianPhone') || '').trim() || null
  const guardianEmail =
    String(formData.get('guardianEmail') || '').trim() || null
  const clinicalSummary =
    String(formData.get('clinicalSummary') || '').trim() || null

  if (
    fullName.length < 2 ||
    fullName.length > 120 ||
    (guardianPhone && guardianPhone.length > 40) ||
    (guardianEmail && guardianEmail.length > 254) ||
    (clinicalSummary && clinicalSummary.length > 5000)
  ) {
    redirect('/dashboard/therapist?tab=patients&error=Check+the+patient+details+and+try+again')
  }

  const clientCode = `CL-${Math.floor(100000 + Math.random() * 900000)}`
  const { data, error } = await supabase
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

  if (error || !data) {
    redirect(
      `/dashboard/therapist?tab=patients&error=${encodeURIComponent(error?.message || 'Unable to register patient')}`
    )
  }

  revalidatePath('/dashboard/therapist')
  revalidatePath('/dashboard/clients')
  redirect(`/dashboard/therapist?tab=patients&success=Patient+registered&clientId=${data.id}`)
}

export async function recordTherapistCheckup(formData: FormData) {
  const { supabase, user, profile } = await getTherapistProfile()
  const clientId = String(formData.get('clientId') || '').trim()
  const sessionId = String(formData.get('sessionId') || '').trim() || null
  const checkDate =
    String(formData.get('checkDate') || '').trim() ||
    new Date().toISOString().split('T')[0]
  const chiefComplaint =
    String(formData.get('chiefComplaint') || '').trim() || null
  const vitalSigns = String(formData.get('vitalSigns') || '').trim() || null
  const observations =
    String(formData.get('observations') || '').trim() || null
  const mobilityStatus =
    String(formData.get('mobilityStatus') || '').trim() || null
  const painLevelRaw = String(formData.get('painLevel') || '').trim()
  const painLevel = painLevelRaw === '' ? null : Number(painLevelRaw)
  const assessmentSummary =
    String(formData.get('assessmentSummary') || '').trim() || null

  if (
    !clientId ||
    !/^\d{4}-\d{2}-\d{2}$/.test(checkDate) ||
    (painLevel !== null &&
      (!Number.isInteger(painLevel) || painLevel < 0 || painLevel > 10))
  ) {
    redirect('/dashboard/therapist?tab=checks&error=Enter+valid+patient+check+details')
  }

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('organization_id', profile.organization_id)
    .maybeSingle()
  if (!client) redirect('/dashboard/therapist?tab=checks&error=Patient+not+found+in+your+centre')

  if (sessionId) {
    const { data: session } = await supabase
      .from('therapy_sessions')
      .select('id')
      .eq('id', sessionId)
      .eq('organization_id', profile.organization_id)
      .eq('client_id', clientId)
      .maybeSingle()
    if (!session) redirect('/dashboard/therapist?tab=checks&error=Invalid+session+for+this+patient')
  }

  const { error } = await supabase.from('therapist_checkups').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    session_id: sessionId,
    checked_by: user.id,
    check_date: checkDate,
    chief_complaint: chiefComplaint,
    vital_signs: vitalSigns,
    observations,
    mobility_status: mobilityStatus,
    pain_level: painLevel,
    assessment_summary: assessmentSummary,
  })

  if (error) {
    redirect(`/dashboard/therapist?tab=checks&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/therapist')
  revalidatePath('/dashboard/clients')
  redirect('/dashboard/therapist?tab=checks&success=Patient+check+recorded')
}

export async function recordTherapistDiagnosis(formData: FormData) {
  const { supabase, user, profile } = await getTherapistProfile()
  const clientId = String(formData.get('clientId') || '').trim()
  const checkupId = String(formData.get('checkupId') || '').trim() || null
  const diagnosisDate =
    String(formData.get('diagnosisDate') || '').trim() ||
    new Date().toISOString().split('T')[0]
  const diagnosisType =
    String(formData.get('diagnosisType') || '').trim()
  const diagnosis = String(formData.get('diagnosis') || '').trim()
  const clinicalFindings =
    String(formData.get('clinicalFindings') || '').trim() || null
  const recommendations =
    String(formData.get('recommendations') || '').trim() || null

  if (
    !clientId ||
    !['Preliminary', 'Working', 'Confirmed'].includes(diagnosisType) ||
    !diagnosis ||
    diagnosis.length > 500 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(diagnosisDate)
  ) {
    redirect('/dashboard/therapist?tab=diagnoses&error=Enter+valid+diagnosis+details')
  }

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('organization_id', profile.organization_id)
    .maybeSingle()
  if (!client) redirect('/dashboard/therapist?tab=diagnoses&error=Patient+not+found+in+your+centre')

  if (checkupId) {
    const { data: checkup } = await supabase
      .from('therapist_checkups')
      .select('id')
      .eq('id', checkupId)
      .eq('organization_id', profile.organization_id)
      .eq('client_id', clientId)
      .maybeSingle()
    if (!checkup) redirect('/dashboard/therapist?tab=diagnoses&error=Invalid+check+for+this+patient')
  }

  const { error } = await supabase.from('therapist_diagnoses').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    checkup_id: checkupId,
    diagnosed_by: user.id,
    diagnosis_date: diagnosisDate,
    diagnosis_type: diagnosisType,
    diagnosis,
    clinical_findings: clinicalFindings,
    recommendations,
  })

  if (error) {
    redirect(`/dashboard/therapist?tab=diagnoses&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/therapist')
  revalidatePath('/dashboard/clients')
  redirect('/dashboard/therapist?tab=diagnoses&success=Diagnosis+recorded')
}

export async function createTherapistReport(formData: FormData) {
  const { supabase, user, profile } = await getTherapistProfile()
  const clientId = String(formData.get('clientId') || '').trim()
  const diagnosisId = String(formData.get('diagnosisId') || '').trim() || null
  const reportDate =
    String(formData.get('reportDate') || '').trim() ||
    new Date().toISOString().split('T')[0]
  const reportType = String(formData.get('reportType') || '').trim()
  const title = String(formData.get('title') || '').trim()
  const findings = String(formData.get('findings') || '').trim() || null
  const treatmentSummary =
    String(formData.get('treatmentSummary') || '').trim() || null
  const progressSummary =
    String(formData.get('progressSummary') || '').trim() || null
  const nextSteps = String(formData.get('nextSteps') || '').trim() || null
  const status = String(formData.get('status') || 'draft')

  if (
    !clientId ||
    !['Assessment Report', 'Progress Report', 'Session Report', 'Discharge Report'].includes(reportType) ||
    !title ||
    title.length > 160 ||
    !['draft', 'final'].includes(status) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(reportDate)
  ) {
    redirect('/dashboard/therapist?tab=reports&error=Enter+valid+report+details')
  }

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('organization_id', profile.organization_id)
    .maybeSingle()
  if (!client) redirect('/dashboard/therapist?tab=reports&error=Patient+not+found+in+your+centre')

  if (diagnosisId) {
    const { data: diagnosis } = await supabase
      .from('therapist_diagnoses')
      .select('id')
      .eq('id', diagnosisId)
      .eq('organization_id', profile.organization_id)
      .eq('client_id', clientId)
      .maybeSingle()
    if (!diagnosis) redirect('/dashboard/therapist?tab=reports&error=Invalid+diagnosis+for+this+patient')
  }

  const { error } = await supabase.from('therapist_reports').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    diagnosis_id: diagnosisId,
    prepared_by: user.id,
    report_date: reportDate,
    report_type: reportType,
    title,
    findings,
    treatment_summary: treatmentSummary,
    progress_summary: progressSummary,
    next_steps: nextSteps,
    status,
  })

  if (error) {
    redirect(`/dashboard/therapist?tab=reports&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/therapist')
  redirect('/dashboard/therapist?tab=reports&success=Clinical+report+saved')
}
