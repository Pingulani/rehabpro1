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
  const eventDate = String(formData.get('eventDate') || '').trim()
  const startTime = String(formData.get('startTime') || '').trim()
  const location = String(formData.get('location') || '').trim() || null
  const leadStaffId =
    (formData.get('leadStaffId') as string)?.trim() || profile.id
  const budgetCategory =
    (formData.get('budgetCategory') as string)?.trim() ||
    'Community Outreach & Events'
  const budgetAmount = Number(formData.get('budgetAmount') || 0)
  const parsedEventDate = new Date(`${eventDate}T00:00:00Z`)

  if (
    !title ||
    title.length > 160 ||
    !EVENT_TYPES.includes(eventType) ||
    (description && description.length > 3000) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
    !Number.isFinite(parsedEventDate.getTime()) ||
    parsedEventDate.toISOString().slice(0, 10) !== eventDate ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
    (location && location.length > 200) ||
    !budgetCategory ||
    budgetCategory.length > 120 ||
    !Number.isFinite(budgetAmount) ||
    budgetAmount < 0 ||
    budgetAmount > 1_000_000_000
  ) {
    redirect('/dashboard/events?error=Check+the+event+details+and+try+again')
  }

  const submittedParticipants = formData
    .getAll('participantIds')
    .filter((value): value is string => typeof value === 'string')
  const { data: eventId, error } = await supabase.rpc('create_legacy_centre_event', {
    p_title: title,
    p_event_type: eventType,
    p_event_date: eventDate,
    p_start_time: startTime,
    p_location: location,
    p_lead_staff_id: leadStaffId,
    p_budget_category: budgetCategory,
    p_estimated_budget: budgetAmount,
    p_participant_ids: submittedParticipants,
    p_description: description,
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
      actual_expense: actualAmount,
      attendance_count: attendanceCount,
      updated_at: new Date().toISOString(),
    })
    .eq('id', eventId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'upcoming')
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
