'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

export async function createTherapySession(formData: FormData) {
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
    profile.role !== 'receptionist'
  ) {
    redirect('/dashboard/schedule?error=Only+active+receptionists+can+create+bookings')
  }

  const clientId = (formData.get('clientId') as string)?.trim()
  const therapistId = (formData.get('therapistId') as string)?.trim()
  const sessionDate = (formData.get('sessionDate') as string)?.trim()
  const startTime = (formData.get('startTime') as string)?.trim()
  const durationMinutes = Number(formData.get('durationMinutes') || 45)
  const therapyType =
    (formData.get('therapyType') as string)?.trim() || 'Physical Therapy'
  const roomLocation =
    (formData.get('roomLocation') as string)?.trim() || null
  const followUpDueDate =
    (formData.get('followUpDueDate') as string)?.trim() || null
  const sessionNotes =
    (formData.get('sessionNotes') as string)?.trim() || null

  if (!clientId || !therapistId || !sessionDate || !startTime) {
    redirect(
      '/dashboard/schedule?error=Please+fill+in+client,+therapist,+date,+and+start+time'
    )
  }

  const { error } = await supabase.from('therapy_sessions').insert({
    organization_id: profile.organization_id,
    client_id: clientId,
    therapist_id: therapistId,
    session_date: sessionDate,
    start_time: startTime,
    duration_minutes: durationMinutes > 0 ? durationMinutes : 45,
    therapy_type: therapyType,
    room_location: roomLocation,
    status: 'scheduled',
    follow_up_due_date: followUpDueDate,
    session_notes: sessionNotes,
    created_by: user.id,
  })

  if (error) {
    redirect(
      `/dashboard/schedule?error=${encodeURIComponent(error.message)}`
    )
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/schedule')
  redirect('/dashboard/schedule')
}

export async function updateSessionStatus(formData: FormData) {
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

  if (
    !profile?.organization_id ||
    profile.status !== 'active' ||
    profile.role !== 'receptionist'
  ) {
    redirect('/dashboard/schedule?error=Only+active+receptionists+can+update+bookings')
  }

  const sessionId = String(formData.get('sessionId') || '').trim()
  const status = String(formData.get('status') || '').trim()
  if (!sessionId || !['scheduled', 'completed', 'cancelled', 'no_show'].includes(status)) {
    redirect('/dashboard/schedule?error=Invalid+booking+status')
  }

  const { error } = await supabase
    .from('therapy_sessions')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', sessionId)
    .eq('organization_id', profile.organization_id)

  if (error) {
    redirect(`/dashboard/schedule?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/schedule')
}