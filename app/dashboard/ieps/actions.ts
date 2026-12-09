'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

function isValidIsoDate(value: string) {
  const parsed = Date.parse(value)
  return (
    Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === value
  )
}

const TEMPLATE_STARTER_GOALS: Record<
  string,
  {
    domain: string
    goal_description: string
    baseline_level: string
    target_criteria: string
  }[]
> = {
  'Motor & Mobility Rehabilitation': [
    {
      domain: 'Gross Motor',
      goal_description:
        'Improve independent standing balance and weight-shifting stability during therapeutic exercises.',
      baseline_level: 'Requires moderate support after 15 seconds',
      target_criteria: 'Maintains unsupported standing balance for 60 seconds across 3 consecutive sessions',
    },
    {
      domain: 'Gait & Ambulation',
      goal_description:
        'Walk safely along level indoor surfaces using prescribed assistive device with symmetric step length.',
      baseline_level: 'Ambulates 10 meters with minimal physical assistance',
      target_criteria: 'Ambulates 30 meters independently without loss of balance',
    },
    {
      domain: 'Range of Motion & Strength',
      goal_description:
        'Increase active lower-limb flexion and functional transfer strength from seated to standing.',
      baseline_level: 'Requires 2 verbal cues and upper-limb push-off',
      target_criteria: 'Completes 5 sit-to-stand repetitions smoothly with standby supervision',
    },
  ],
  'Speech & Language Development': [
    {
      domain: 'Expressive Communication',
      goal_description:
        'Use functional 2-to-3 word phrases or AAC symbols to request preferred items and basic needs.',
      baseline_level: 'Communicates primarily via single words or gestures',
      target_criteria: 'Uses 2+ word combinations in 80% of structured therapy opportunities',
    },
    {
      domain: 'Receptive Language',
      goal_description:
        'Follow two-step contextual instructions during structured play and daily routines.',
      baseline_level: 'Follows single-step directions with visual prompts',
      target_criteria: 'Follows 2-step directions with 85% accuracy without visual cues',
    },
  ],
  'Occupational & Daily Living': [
    {
      domain: 'Fine Motor & Dexterity',
      goal_description:
        'Demonstrate controlled pincer grasp and bilateral hand coordination during tabletop tasks.',
      baseline_level: 'Uses palmar grasp with frequent object drops',
      target_criteria: 'Completes pegboard and utensil grasp tasks with 80% accuracy',
    },
    {
      domain: 'Activities of Daily Living (ADLs)',
      goal_description:
        'Increase independence in upper-body dressing and self-feeding routines.',
      baseline_level: 'Requires physical setup and step-by-step guidance',
      target_criteria: 'Completes routine with minimal verbal prompting across 4 sessions',
    },
  ],
  'Behavioral & Cognitive Support': [
    {
      domain: 'Attention & Task Engagement',
      goal_description:
        'Sustain focused participation on structured therapeutic activities before requesting a break.',
      baseline_level: 'Engages for 3 minutes before off-task behavior',
      target_criteria: 'Sustains 12 minutes of task engagement with 1 redirection or fewer',
    },
    {
      domain: 'Emotional Self-Regulation',
      goal_description:
        'Identify frustration triggers and use a taught coping strategy (deep breathing or break card).',
      baseline_level: 'Requires immediate therapist co-regulation during transitions',
      target_criteria: 'Uses coping strategy independently in 4 out of 5 transitions',
    },
  ],
}

export async function createClientIep(formData: FormData) {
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
    redirect('/dashboard/ieps?error=An+active+clinical+profile+is+required')
  }

  const clientId = (formData.get('clientId') as string)?.trim()
  const templateName =
    (formData.get('templateName') as string)?.trim() ||
    'Motor & Mobility Rehabilitation'
  const title = (formData.get('title') as string)?.trim()
  const startDate =
    (formData.get('startDate') as string)?.trim() ||
    new Date().toISOString().split('T')[0]
  const reviewDate = (formData.get('reviewDate') as string)?.trim() || null
  const summaryNotes =
    (formData.get('summaryNotes') as string)?.trim() || null
  const seedTemplateGoals = formData.get('seedTemplateGoals') === 'on'

  if (
    !clientId ||
    !title ||
    title.length > 160 ||
    (summaryNotes && summaryNotes.length > 2000) ||
    (!Object.keys(TEMPLATE_STARTER_GOALS).includes(templateName) &&
      templateName !== 'Custom Multidisciplinary Plan') ||
    !isValidIsoDate(startDate) ||
    (reviewDate &&
      (!isValidIsoDate(reviewDate) || reviewDate < startDate))
  ) {
    redirect('/dashboard/ieps?new=1&error=Please+select+a+client+and+plan+title')
  }

  const { data: client, error: clientError } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('organization_id', profile.organization_id)
    .neq('status', 'discharged')
    .maybeSingle()

  if (clientError || !client) {
    redirect('/dashboard/ieps?new=1&error=Select+an+active+client+from+your+centre')
  }

  const { data: createdIep, error } = await supabase
    .from('client_ieps')
    .insert({
      organization_id: profile.organization_id,
      client_id: clientId,
      lead_therapist_id: user.id,
      template_name: templateName,
      title,
      start_date: startDate,
      review_date: reviewDate,
      status: 'active',
      summary_notes: summaryNotes,
      created_by: user.id,
    })
    .select('id')
    .single()

  if (error || !createdIep) {
    redirect(
      `/dashboard/ieps?new=1&error=${encodeURIComponent(
        error?.message || 'Failed to create IEP plan'
      )}`
    )
  }

  if (seedTemplateGoals && TEMPLATE_STARTER_GOALS[templateName]) {
    const starterRows = TEMPLATE_STARTER_GOALS[templateName].map((g) => ({
      organization_id: profile.organization_id,
      iep_id: createdIep.id,
      domain: g.domain,
      goal_description: g.goal_description,
      baseline_level: g.baseline_level,
      target_criteria: g.target_criteria,
      target_date: reviewDate,
      progress_percent: 0,
      status: 'in_progress',
    }))

    const { error: starterGoalsError } = await supabase
      .from('iep_goals')
      .insert(starterRows)

    if (starterGoalsError) {
      redirect(
        `/dashboard/ieps/${createdIep.id}?error=${encodeURIComponent(
          `IEP created, but starter goals could not be added: ${starterGoalsError.message}`
        )}`
      )
    }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/ieps')
  redirect(`/dashboard/ieps/${createdIep.id}`)
}

export async function updateIepStatus(formData: FormData) {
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
  const iepId = (formData.get('iepId') as string)?.trim()
  const status = (formData.get('status') as string)?.trim()

  if (
    !profile?.organization_id ||
    profile.status !== 'active' ||
    !['centre_admin', 'therapist'].includes(profile.role) ||
    !iepId ||
    !['draft', 'active', 'completed', 'archived'].includes(status)
  ) {
    redirect('/dashboard/ieps?error=You+are+not+authorized+to+change+this+plan')
  }

  const { data, error } = await supabase
    .from('client_ieps')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', iepId)
    .eq('organization_id', profile.organization_id)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/ieps/${iepId}?error=${encodeURIComponent(
        error?.message || 'IEP was not found in your centre'
      )}`
    )
  }

  revalidatePath('/dashboard/ieps')
  revalidatePath(`/dashboard/ieps/${iepId}`)
}

export async function addIepGoal(formData: FormData) {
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

  const iepId = (formData.get('iepId') as string)?.trim()
  const domain = (formData.get('domain') as string)?.trim() || 'Functional Goal'
  const goalDescription = (formData.get('goalDescription') as string)?.trim()
  const baselineLevel =
    (formData.get('baselineLevel') as string)?.trim() || null
  const targetCriteria =
    (formData.get('targetCriteria') as string)?.trim() || null
  const targetDate = (formData.get('targetDate') as string)?.trim() || null

  if (
    !profile?.organization_id ||
    profile.status !== 'active' ||
    !['centre_admin', 'therapist'].includes(profile.role) ||
    !iepId ||
    !goalDescription ||
    goalDescription.length > 2000
  ) {
    redirect(`/dashboard/ieps/${iepId}?error=Goal+description+is+required`)
  }

  const { data: iep } = await supabase
    .from('client_ieps')
    .select('id')
    .eq('id', iepId)
    .eq('organization_id', profile.organization_id)
    .maybeSingle()
  if (!iep) {
    redirect(`/dashboard/ieps?error=IEP+not+found+in+your+centre`)
  }

  const { error } = await supabase.from('iep_goals').insert({
    organization_id: profile.organization_id,
    iep_id: iepId,
    domain,
    goal_description: goalDescription,
    baseline_level: baselineLevel,
    target_criteria: targetCriteria,
    target_date: targetDate,
    progress_percent: 0,
    status: 'in_progress',
  })

  if (error) {
    redirect(
      `/dashboard/ieps/${iepId}?error=${encodeURIComponent(error.message)}`
    )
  }

  revalidatePath('/dashboard/ieps')
  revalidatePath(`/dashboard/ieps/${iepId}`)
  redirect(`/dashboard/ieps/${iepId}`)
}

export async function updateIepGoalProgress(formData: FormData) {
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
    redirect('/dashboard/ieps?error=You+are+not+authorized+to+update+clinical+progress')
  }

  const goalId = (formData.get('goalId') as string)?.trim()
  const iepId = (formData.get('iepId') as string)?.trim()
  const rawPercentValue = formData.get('progressPercent')
  const rawPercent = Number(rawPercentValue)
  if (
    !goalId ||
    !iepId ||
    rawPercentValue === null ||
    !Number.isInteger(rawPercent) ||
    rawPercent < 0 ||
    rawPercent > 100
  ) {
    redirect(`/dashboard/ieps/${iepId}?error=Enter+a+valid+progress+value+from+0+to+100`)
  }

  const { data: goal, error: goalError } = await supabase
    .from('iep_goals')
    .select('id')
    .eq('id', goalId)
    .eq('iep_id', iepId)
    .eq('organization_id', profile.organization_id)
    .maybeSingle()

  if (goalError || !goal) {
    redirect(
      `/dashboard/ieps/${iepId}?error=${encodeURIComponent(
        goalError?.message || 'Goal not found in your centre'
      )}`
    )
  }

  const progressPercent = rawPercent
  const requestedStatus = (formData.get('status') as string)?.trim()
  const latestProgressNote =
    (formData.get('latestProgressNote') as string)?.trim() || null
  const allowedStatuses = ['not_started', 'in_progress', 'achieved', 'revised']

  if (
    !allowedStatuses.includes(requestedStatus) ||
    (latestProgressNote && latestProgressNote.length > 2000)
  ) {
    redirect(`/dashboard/ieps/${iepId}?error=Choose+a+valid+goal+status`)
  }

  const status = progressPercent === 100 ? 'achieved' : requestedStatus

    const { error } = await supabase.rpc('record_iep_goal_progress', {
      p_goal_id: goalId,
      p_organization_id: profile.organization_id,
      p_progress_percent: progressPercent,
      p_status: status,
      p_note: latestProgressNote,
    })

    if (error) {
    redirect(
      `/dashboard/ieps/${iepId}?error=${encodeURIComponent(
          `Progress update failed: ${error.message}`
      )}`
    )
  }

  revalidatePath('/dashboard/ieps')
  revalidatePath(`/dashboard/ieps/${iepId}`)
}