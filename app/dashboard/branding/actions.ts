'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

async function logAuditEvent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  userId: string,
  action: string,
  details: Record<string, unknown>
) {
  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    user_id: userId,
    action,
    details,
  })
}

export async function updateCentreBranding(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
    redirect('/dashboard/branding?error=No+organization+linked+to+your+account')
  }

  if (profile.role !== 'centre_admin') {
    redirect(
      '/dashboard/branding?error=Only+Centre+Admins+can+modify+white-label+branding'
    )
  }

  const name = (formData.get('name') as string)?.trim()
  const tagline = (formData.get('tagline') as string)?.trim() || null
  const rawColor = (formData.get('primaryColor') as string)?.trim() || '#0d9488'
  const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(rawColor)
    ? rawColor
    : '#0d9488'
  const currencySymbol =
    (formData.get('currencySymbol') as string)?.trim().slice(0, 6) || '$'
  const contactEmail =
    (formData.get('contactEmail') as string)?.trim() || null
  const contactPhone =
    (formData.get('contactPhone') as string)?.trim() || null
  const address = (formData.get('address') as string)?.trim() || null
  const reportHeaderNote =
    (formData.get('reportHeaderNote') as string)?.trim() || null
  const reportFooterNote =
    (formData.get('reportFooterNote') as string)?.trim() || null

  if (!name) {
    redirect('/dashboard/branding?error=Centre+name+is+required')
  }

  const { error } = await supabase
    .from('organizations')
    .update({
      name,
      tagline,
      primary_color: primaryColor,
      currency_symbol: currencySymbol,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      address,
      report_header_note: reportHeaderNote,
      report_footer_note: reportFooterNote,
    })
    .eq('id', profile.organization_id)

  if (error) {
    redirect(`/dashboard/branding?error=${encodeURIComponent(error.message)}`)
  }

  await logAuditEvent(
    supabase,
    profile.organization_id,
    user.id,
    'branding.updated',
    {
      centre_name: name,
      primary_color: primaryColor,
      currency_symbol: currencySymbol,
    }
  )

  revalidatePath('/dashboard', 'layout')
  revalidatePath('/dashboard/branding')
  redirect('/dashboard/branding?success=Centre+branding+and+templates+saved')
}

export async function uploadCentreLogo(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id || profile.role !== 'centre_admin') {
    redirect(
      '/dashboard/branding?error=Only+Centre+Admins+can+upload+a+centre+logo'
    )
  }

  const file = formData.get('logoFile') as File | null
  if (!file || file.size === 0) {
    redirect('/dashboard/branding?error=Please+choose+an+image+file+to+upload')
  }

  if (file.size > 2 * 1024 * 1024) {
    redirect('/dashboard/branding?error=Logo+file+must+be+under+2+MB')
  }

  const allowedTypes = [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml',
  ]
  if (!allowedTypes.includes(file.type)) {
    redirect(
      '/dashboard/branding?error=Please+upload+a+PNG,+JPG,+WEBP,+or+SVG+image'
    )
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
  const filePath = `${profile.organization_id}/logo-${Date.now()}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from('centre-branding')
    .upload(filePath, file, {
      upsert: true,
      contentType: file.type,
    })

  if (uploadError) {
    redirect(
      `/dashboard/branding?error=${encodeURIComponent(uploadError.message)}`
    )
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from('centre-branding').getPublicUrl(filePath)

  const { error: updateError } = await supabase
    .from('organizations')
    .update({ logo_url: publicUrl })
    .eq('id', profile.organization_id)

  if (updateError) {
    redirect(
      `/dashboard/branding?error=${encodeURIComponent(updateError.message)}`
    )
  }

  await logAuditEvent(
    supabase,
    profile.organization_id,
    user.id,
    'branding.logo_uploaded',
    { file_name: file.name }
  )

  revalidatePath('/dashboard', 'layout')
  revalidatePath('/dashboard/branding')
  redirect('/dashboard/branding?success=Centre+logo+uploaded+and+applied')
}

export async function removeCentreLogo() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id || profile.role !== 'centre_admin') {
    redirect('/dashboard/branding?error=Unauthorized')
  }

  await supabase
    .from('organizations')
    .update({ logo_url: null })
    .eq('id', profile.organization_id)

  await logAuditEvent(
    supabase,
    profile.organization_id,
    user.id,
    'branding.logo_removed',
    {}
  )

  revalidatePath('/dashboard', 'layout')
  revalidatePath('/dashboard/branding')
  redirect('/dashboard/branding?success=Centre+logo+removed')
}

export async function updateSubscriptionPlan(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id || profile.role !== 'centre_admin') {
    redirect(
      '/dashboard/branding?error=Only+Centre+Admins+can+manage+subscription+plans'
    )
  }

  const selectedTier = (formData.get('planTier') as string)?.trim().toLowerCase()

  const tierConfigs: Record<
    string,
    { maxUsers: number; maxClients: number; enumCandidates: string[] }
  > = {
    basic: {
      maxUsers: 5,
      maxClients: 50,
      enumCandidates: ['basic', 'Basic'],
    },
    pro: {
      maxUsers: 25,
      maxClients: 500,
      enumCandidates: ['pro', 'Pro', 'professional', 'Professional'],
    },
    enterprise: {
      maxUsers: 100,
      maxClients: 100000,
      enumCandidates: ['enterprise', 'Enterprise'],
    },
  }

  const config = tierConfigs[selectedTier] || tierConfigs.basic

  // Try matching enum label safely
  let updated = false
  let lastErrorMessage = ''

  for (const candidate of config.enumCandidates) {
    const { error } = await supabase
      .from('organizations')
      .update({
        subscription_plan: candidate,
        max_users: config.maxUsers,
        max_clients: config.maxClients,
      })
      .eq('id', profile.organization_id)

    if (!error) {
      updated = true
      break
    }
    lastErrorMessage = error.message
  }

  // Fallback: update capacity limits even if enum uses a custom label
  if (!updated) {
    const { error: fallbackError } = await supabase
      .from('organizations')
      .update({
        max_users: config.maxUsers,
        max_clients: config.maxClients,
      })
      .eq('id', profile.organization_id)

    if (fallbackError) {
      redirect(
        `/dashboard/branding?error=${encodeURIComponent(
          lastErrorMessage || fallbackError.message
        )}`
      )
    }
  }

  await logAuditEvent(
    supabase,
    profile.organization_id,
    user.id,
    'billing.plan_updated',
    {
      tier: selectedTier,
      max_users: config.maxUsers,
      max_clients: config.maxClients,
    }
  )

  revalidatePath('/dashboard', 'layout')
  revalidatePath('/dashboard/branding')
  redirect(
    `/dashboard/branding?success=${encodeURIComponent(
      `Subscription limits updated (${config.maxUsers} staff seats, ${config.maxClients.toLocaleString()} clients).`
    )}`
  )
}