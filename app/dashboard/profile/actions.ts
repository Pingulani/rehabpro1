'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

const PROFILE_PATH = '/dashboard/profile'
const AVATAR_BUCKET = 'rehabpro-profile-photos'
const MAX_AVATAR_SIZE = 1024 * 1024
const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

async function getCurrentUser() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()

  if (error) {
    console.error('Unable to verify the current user:', error)
    redirect('/login?error=auth-check-failed')
  }

  if (!data.user) {
    redirect('/login')
  }

  return { supabase, user: data.user }
}

function redirectToProfile(query: string): never {
  redirect(`${PROFILE_PATH}?${query}`)
}

function refreshProfileViews() {
  revalidatePath(PROFILE_PATH)
  revalidatePath('/dashboard', 'layout')
}

export async function saveProfileDetails(formData: FormData) {
  const { supabase } = await getCurrentUser()
  const fullName = String(formData.get('fullName') ?? '').trim()
  const phone = String(formData.get('phone') ?? '').trim()

  if (fullName.length < 2 || fullName.length > 120 || phone.length > 40) {
    redirectToProfile('error=invalid-profile-details')
  }

  const { error } = await supabase.rpc('update_my_profile_details', {
    p_full_name: fullName,
    p_phone: phone || null,
  })

  if (error) {
    console.error('Unable to save profile details:', error)
    redirectToProfile('error=profile-save-failed')
  }

  refreshProfileViews()
  redirectToProfile('status=profile-saved')
}

export async function requestEmailChange(formData: FormData) {
  const { supabase, user } = await getCurrentUser()
  const email = String(formData.get('email') ?? '').trim().toLowerCase()

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    redirectToProfile('error=invalid-email')
  }

  if (email === user.email?.toLowerCase()) {
    redirectToProfile('status=email-unchanged')
  }

  const { error } = await supabase.auth.updateUser({ email })

  if (error) {
    console.error('Unable to request an email change:', error)
    redirectToProfile('error=email-change-failed')
  }

  refreshProfileViews()
  redirectToProfile('status=email-confirmation-sent')
}

export async function changePassword(formData: FormData) {
  const { supabase, user } = await getCurrentUser()
  const currentPassword = String(formData.get('currentPassword') ?? '')
  const newPassword = String(formData.get('newPassword') ?? '')
  const confirmPassword = String(formData.get('confirmPassword') ?? '')

  if (!user.email) {
    redirectToProfile('error=password-change-unavailable')
  }

  if (newPassword.length < 6 || newPassword.length > 128) {
    redirectToProfile('error=invalid-new-password')
  }

  if (newPassword !== confirmPassword) {
    redirectToProfile('error=passwords-do-not-match')
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })

  if (verifyError) {
    redirectToProfile('error=current-password-incorrect')
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword })

  if (error) {
    console.error('Unable to change the account password:', error)
    redirectToProfile('error=password-change-failed')
  }

  redirectToProfile('status=password-changed')
}

export async function uploadProfilePhoto(formData: FormData) {
  const { supabase, user } = await getCurrentUser()
  const photo = formData.get('photo')

  if (!(photo instanceof File) || photo.size === 0) {
    redirectToProfile('error=photo-required')
  }

  if (!ALLOWED_AVATAR_TYPES.has(photo.type) || photo.size > MAX_AVATAR_SIZE) {
    redirectToProfile('error=invalid-photo')
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('avatar_path')
    .eq('id', user.id)
    .single()

  if (profileError) {
    console.error('Unable to read the current profile photo:', profileError)
    redirectToProfile('error=profile-load-failed')
  }

  const avatarPath = `${user.id}/${randomUUID()}`
  const storage = supabase.storage.from(AVATAR_BUCKET)
  const { error: uploadError } = await storage.upload(avatarPath, photo, {
    cacheControl: '3600',
    contentType: photo.type,
    upsert: false,
  })

  if (uploadError) {
    console.error('Unable to upload the profile photo:', uploadError)
    redirectToProfile('error=photo-upload-failed')
  }

  const { error: updateError } = await supabase.rpc(
    'update_my_profile_avatar',
    { p_avatar_path: avatarPath }
  )

  if (updateError) {
    console.error('Unable to save the profile photo path:', updateError)
    const { error: cleanupError } = await storage.remove([avatarPath])
    if (cleanupError) {
      console.error('Unable to remove the unused profile photo:', cleanupError)
    }
    redirectToProfile('error=photo-save-failed')
  }

  const oldAvatarPath = profile.avatar_path
  if (oldAvatarPath && oldAvatarPath.startsWith(`${user.id}/`)) {
    const { error: removeError } = await storage.remove([oldAvatarPath])
    if (removeError) {
      console.error('Unable to remove the previous profile photo:', removeError)
      refreshProfileViews()
      redirectToProfile('status=photo-updated-cleanup-pending')
    }
  }

  refreshProfileViews()
  redirectToProfile('status=photo-updated')
}
