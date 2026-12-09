'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

const EVENT_TYPES = [
  'Meeting',
  'Workshop',
  'Training',
  'Rehabilitation Activity',
  'Outreach',
  'Other',
]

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
    redirect('/dashboard/events?error=Only+active+Centre+Admins+can+manage+events')
  }

  return { supabase, profile }
}

export async function createCentreEvent(formData: FormData) {
  const { supabase, profile } = await getCentreAdmin()
  const title = (formData.get('title') as string)?.trim()
  const eventType = (formData.get('eventType') as string)?.trim()
  const description = (formData.get('description') as string)?.trim() || null
  const startsAtRaw = (formData.get('startsAt') as string)?.trim()
  const endsAtRaw = (formData.get('endsAt') as string)?.trim()
  const venue = (formData.get('venue') as string)?.trim() || null
  const coordinatorId =
    (formData.get('coordinatorId') as string)?.trim() || profile.id
  const budgetAmount = Number(formData.get('budgetAmount') || 0)
  const currencyCode = (formData.get('currencyCode') as string)?.trim()
  const startsAt = new Date(startsAtRaw)
  const endsAt = new Date(endsAtRaw)

  if (
    !title ||
    title.length > 160 ||
    !EVENT_TYPES.includes(eventType) ||
    (description && description.length > 3000) ||
    !startsAtRaw ||
    !endsAtRaw ||
    !Number.isFinite(startsAt.getTime()) ||
    !Number.isFinite(endsAt.getTime()) ||
    endsAt <= startsAt ||
    (venue && venue.length > 200) ||
    !Number.isFinite(budgetAmount) ||
    budgetAmount < 0 ||
    budgetAmount > 1_000_000_000 ||
    !['MWK', 'USD'].includes(currencyCode)
  ) {
    redirect('/dashboard/events?error=Check+the+event+details+and+try+again')
  }

  const submittedParticipants = formData
    .getAll('participantIds')
    .filter((value): value is string => typeof value === 'string')
  const { data: eventId, error } = await supabase.rpc('create_centre_event', {
    p_title: title,
    p_event_type: eventType,
    p_description: description,
    p_starts_at: startsAt.toISOString(),
    p_ends_at: endsAt.toISOString(),
    p_venue: venue,
    p_coordinator_id: coordinatorId,
    p_budget_amount: budgetAmount,
    p_currency_code: currencyCode,
    p_participant_ids: submittedParticipants,
  })

  if (error || !eventId) {
    redirect(
      `/dashboard/events?error=${encodeURIComponent(
        error?.message || 'Could not create event and participant assignments'
      )}`
    )
  }

  revalidatePath('/dashboard/events')
  redirect('/dashboard/events?success=Event+scheduled')
}

export async function updateCentreEvent(formData: FormData) {
  const { supabase, profile } = await getCentreAdmin()
  const eventId = (formData.get('eventId') as string)?.trim()
  const status = (formData.get('status') as string)?.trim()
  const outcomeNotes = (formData.get('outcomeNotes') as string)?.trim() || null
  const supplierAmount = formData.get('actualAmount')
  const actualAmount =
    supplierAmount === null || supplierAmount === ''
      ? null
      : Number(supplierAmount)
  const rawAttendance = formData.get('attendanceCount')
  const attendanceCount =
    rawAttendance === null || rawAttendance === ''
      ? null
      : Number(rawAttendance)

  if (
    !eventId ||
    !['completed', 'cancelled'].includes(status) ||
    (outcomeNotes && outcomeNotes.length > 3000) ||
    (actualAmount !== null &&
      (!Number.isFinite(actualAmount) ||
        actualAmount < 0 ||
        actualAmount > 1_000_000_000)) ||
    (attendanceCount !== null &&
      (!Number.isInteger(attendanceCount) ||
        attendanceCount < 0 ||
        attendanceCount > 1_000_000))
  ) {
    redirect('/dashboard/events?error=Enter+valid+event+completion+details')
  }

  const { data, error } = await supabase
    .from('centre_events')
    .update({
      status,
      outcome_notes: outcomeNotes,
      actual_amount: actualAmount,
      attendance_count: attendanceCount,
      updated_at: new Date().toISOString(),
    })
    .eq('id', eventId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'scheduled')
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/events?error=${encodeURIComponent(
        error?.message || 'Only scheduled events can be completed or cancelled'
      )}`
    )
  }

  revalidatePath('/dashboard/events')
  redirect(`/dashboard/events?success=Event+${status}`)
}
