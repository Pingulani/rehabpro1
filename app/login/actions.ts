'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../utils/supabase/server'

export async function login(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = String(formData.get('password') ?? '')

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  if (data.user.app_metadata.force_password_change === true) {
    redirect('/setup-password')
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function signupNewCentre(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = String(formData.get('password') ?? '')
  const fullName = formData.get('fullName') as string
  const centreName = formData.get('centreName') as string
  const rawPlan = (formData.get('plan') as string) || 'basic'
  const confirmation = String(formData.get('confirmPassword') ?? '')

  if (password.length < 6 || password.length > 128) {
    redirect(
      `/login?mode=register&error=${encodeURIComponent('Password must be between 6 and 128 characters.')}`
    )
  }

  if (password !== confirmation) {
    redirect(
      `/login?mode=register&error=${encodeURIComponent('The passwords do not match.')}`
    )
  }

  const validPlans = ['basic', 'professional', 'enterprise'] as const
  const plan = validPlans.includes(rawPlan as (typeof validPlans)[number])
    ? rawPlan
    : 'basic'

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        signup_type: 'new_centre',
        full_name: fullName,
        centre_name: centreName,
        plan,
      },
    },
  })

  if (error) {
    redirect(
      `/login?mode=register&plan=${encodeURIComponent(plan)}&error=${encodeURIComponent(error.message)}`
    )
  }

  if (!data.session) {
    redirect(
      `/login?mode=register&plan=${encodeURIComponent(plan)}&error=${encodeURIComponent(
        'Centre created! Please turn off "Confirm email" in Supabase Auth settings, then sign in.'
      )}`
    )
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}