'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../utils/supabase/server'

export async function login(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function signupNewCentre(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const fullName = formData.get('fullName') as string
  const centreName = formData.get('centreName') as string

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        signup_type: 'new_centre',
        full_name: fullName,
        centre_name: centreName,
        plan: 'basic',
      },
    },
  })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  // If Supabase didn't create a live session (e.g. email confirmation is on), tell the user clearly
  if (!data.session) {
    redirect(
      `/login?error=${encodeURIComponent(
        'Centre created! Please turn off "Confirm email" in Supabase Auth settings, then sign in.'
      )}`
    )
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}