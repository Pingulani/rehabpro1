'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

async function getReceptionProfile() {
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
    profile.role !== 'receptionist'
  ) {
    redirect('/dashboard/reception?error=Receptionist+access+is+required')
  }

  return { supabase, user, profile }
}

export async function createReceptionBooking(formData: FormData) {
  const { supabase, user, profile } = await getReceptionProfile()
  const clientId = String(formData.get('clientId') || '').trim()
  const therapistId = String(formData.get('therapistId') || '').trim()
  const sessionDate = String(formData.get('sessionDate') || '').trim()
  const startTime = String(formData.get('startTime') || '').trim()
  const duration = Number(formData.get('durationMinutes') || 45)
  const therapyType = String(formData.get('therapyType') || '').trim()
  const roomLocation = String(formData.get('roomLocation') || '').trim() || null
  const notes = String(formData.get('sessionNotes') || '').trim() || null

  if (
    !clientId ||
    !therapistId ||
    !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
    ![30, 45, 60, 90].includes(duration) ||
    !therapyType ||
    (notes && notes.length > 2000)
  ) {
    redirect('/dashboard/reception?tab=bookings&error=Check+the+booking+details+and+try+again')
  }

  const { data: conflict } = await supabase
    .from('therapy_sessions')
    .select('id')
    .eq('organization_id', profile.organization_id)
    .eq('therapist_id', therapistId)
    .eq('session_date', sessionDate)
    .eq('start_time', startTime)
    .neq('status', 'cancelled')
    .limit(1)
    .maybeSingle()

  if (conflict) {
    redirect('/dashboard/reception?tab=bookings&error=That+clinician+already+has+a+booking+at+that+time')
  }

  const { error } = await supabase.from('therapy_sessions').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    therapist_id: therapistId,
    session_date: sessionDate,
    start_time: startTime,
    duration_minutes: duration,
    therapy_type: therapyType,
    room_location: roomLocation,
    status: 'scheduled',
    session_notes: notes,
    created_by: user.id,
  })

  if (error) {
    redirect(`/dashboard/reception?tab=bookings&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/reception')
  revalidatePath('/dashboard/schedule')
  redirect('/dashboard/reception?tab=bookings&success=Booking+scheduled')
}

export async function updateReceptionBooking(formData: FormData) {
  const { supabase, profile } = await getReceptionProfile()
  const sessionId = String(formData.get('sessionId') || '').trim()
  const status = String(formData.get('status') || '').trim()

  if (!sessionId || !['completed', 'cancelled', 'no_show'].includes(status)) {
    redirect('/dashboard/reception?tab=bookings&error=Invalid+booking+status')
  }

  const { error } = await supabase
    .from('therapy_sessions')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', sessionId)
    .eq('organization_id', profile.organization_id)

  if (error) {
    redirect(`/dashboard/reception?tab=bookings&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/reception')
  revalidatePath('/dashboard/schedule')
  redirect('/dashboard/reception?tab=bookings&success=Booking+updated')
}

export async function recordReceptionPayment(formData: FormData) {
  const { supabase, user, profile } = await getReceptionProfile()
  const clientId = String(formData.get('clientId') || '').trim()
  const sessionId = String(formData.get('sessionId') || '').trim() || null
  const amount = Number(formData.get('amount'))
  const currencyCode = String(formData.get('currencyCode') || 'MWK')
  const paymentMethod = String(formData.get('paymentMethod') || '').trim()
  const paymentReference =
    String(formData.get('paymentReference') || '').trim() || null
  const notes = String(formData.get('notes') || '').trim() || null

  if (
    !clientId ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 1_000_000_000 ||
    !['MWK', 'USD'].includes(currencyCode) ||
    !['Cash', 'Mobile Money', 'Bank Transfer', 'Card', 'Insurance'].includes(paymentMethod)
  ) {
    redirect('/dashboard/reception?tab=payments&error=Enter+valid+payment+details')
  }

  const { error } = await supabase.from('reception_payments').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    session_id: sessionId,
    recorded_by: user.id,
    amount,
    currency_code: currencyCode,
    payment_method: paymentMethod,
    payment_reference: paymentReference,
    notes,
  })

  if (error) {
    redirect(`/dashboard/reception?tab=payments&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/reception')
  redirect('/dashboard/reception?tab=payments&success=Payment+recorded')
}

export async function createReceptionReminder(formData: FormData) {
  const { supabase, user, profile } = await getReceptionProfile()
  const clientId = String(formData.get('clientId') || '').trim()
  const sessionId = String(formData.get('sessionId') || '').trim() || null
  const recipientType = String(formData.get('recipientType') || '').trim()
  const channel = String(formData.get('channel') || '').trim()
  const reminderText = String(formData.get('reminderText') || '').trim()
  const scheduledFor = String(formData.get('scheduledFor') || '').trim()

  if (
    !clientId ||
    !['patient', 'doctor'].includes(recipientType) ||
    !['SMS', 'Email', 'Phone'].includes(channel) ||
    !reminderText ||
    reminderText.length > 2000 ||
    !Number.isFinite(new Date(scheduledFor).getTime())
  ) {
    redirect('/dashboard/reception?tab=reminders&error=Enter+valid+reminder+details')
  }

  const { error } = await supabase.from('reception_reminders').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    session_id: sessionId,
    created_by: user.id,
    recipient_type: recipientType,
    channel,
    reminder_text: reminderText,
    scheduled_for: new Date(scheduledFor).toISOString(),
  })

  if (error) {
    redirect(`/dashboard/reception?tab=reminders&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/reception')
  redirect('/dashboard/reception?tab=reminders&success=Reminder+scheduled')
}

export async function markReceptionReminder(formData: FormData) {
  const { supabase, profile } = await getReceptionProfile()
  const reminderId = String(formData.get('reminderId') || '').trim()
  const status = String(formData.get('status') || '').trim()

  if (!reminderId || !['sent', 'cancelled'].includes(status)) {
    redirect('/dashboard/reception?tab=reminders&error=Invalid+reminder+status')
  }

  const { error } = await supabase
    .from('reception_reminders')
    .update({
      status,
      sent_at: status === 'sent' ? new Date().toISOString() : null,
    })
    .eq('id', reminderId)
    .eq('organization_id', profile.organization_id)

  if (error) {
    redirect(`/dashboard/reception?tab=reminders&error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/reception')
  redirect('/dashboard/reception?tab=reminders&success=Reminder+updated')
}
