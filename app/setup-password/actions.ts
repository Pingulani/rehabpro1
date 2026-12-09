'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createAdminClient } from '../../utils/supabase/admin'
import { createClient } from '../../utils/supabase/server'

export async function setInitialPassword(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    redirect('/login?error=Please+sign+in+again')
  }

  if (user.app_metadata.force_password_change !== true) {
    redirect('/dashboard')
  }

  const password = String(formData.get('password') ?? '')
  const confirmation = String(formData.get('confirmation') ?? '')

  if (password.length < 12 || password.length > 128) {
    redirect('/setup-password?error=invalid-password')
  }

  if (password !== confirmation) {
    redirect('/setup-password?error=password-mismatch')
  }

  const { error: passwordError } = await supabase.auth.updateUser({ password })

  if (passwordError) {
    console.error('Unable to set the initial staff password:', passwordError)
    redirect('/setup-password?error=password-update-failed')
  }

  let admin
  try {
    admin = createAdminClient()
  } catch (error) {
    console.error('Unable to initialize the Supabase admin client:', error)
    redirect('/setup-password?error=account-service-unavailable')
  }

  const { error: metadataError } = await admin.auth.admin.updateUserById(
    user.id,
    {
      app_metadata: {
        ...user.app_metadata,
        force_password_change: false,
      },
    }
  )

  if (metadataError) {
    console.error(
      'Unable to clear the initial password requirement:',
      metadataError
    )
    redirect('/setup-password?error=password-update-failed')
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function signOutFromPasswordSetup() {
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut()

  if (error) {
    console.error('Unable to sign out from password setup:', error)
    redirect('/setup-password?error=sign-out-failed')
  }

  redirect('/login')
}
