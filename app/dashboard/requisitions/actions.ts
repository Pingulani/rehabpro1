'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

const REQUEST_TYPES = [
  'Therapy Materials',
  'Assistive Device',
  'Equipment',
  'Office Supplies',
  'Funds',
  'Transport',
  'Maintenance',
  'Services',
  'Other',
]

async function getActiveProfile() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (error || !profile?.organization_id || profile.status !== 'active') {
    redirect('/dashboard/requisitions?error=An+active+centre+profile+is+required')
  }

  return { supabase, profile }
}

export async function createRequisition(formData: FormData) {
  const { supabase, profile } = await getActiveProfile()
  const title = (formData.get('title') as string)?.trim()
  const requestType = (formData.get('requestType') as string)?.trim()
  const purpose = (formData.get('purpose') as string)?.trim()
  const quantity = Number(formData.get('quantity'))
  const estimatedCost = Number(formData.get('estimatedCost'))
  const currencyCode = (formData.get('currencyCode') as string)?.trim()

  if (
    !title ||
    title.length > 160 ||
    !purpose ||
    purpose.length > 2000 ||
    !REQUEST_TYPES.includes(requestType) ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    quantity > 100000 ||
    !Number.isFinite(estimatedCost) ||
    estimatedCost < 0 ||
    !['MWK', 'USD'].includes(currencyCode)
  ) {
    redirect('/dashboard/requisitions?error=Check+the+requisition+details+and+try+again')
  }

  const { error } = await supabase.from('requisitions').insert({
    organization_id: profile.organization_id,
    requested_by: profile.id,
    title,
    request_type: requestType,
    purpose,
    quantity,
    estimated_cost: estimatedCost,
    currency_code: currencyCode,
  })

  if (error) {
    redirect(`/dashboard/requisitions?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/requisitions')
  redirect('/dashboard/requisitions?success=Requisition+submitted+for+review')
}

export async function reviewRequisition(formData: FormData) {
  const { supabase, profile } = await getActiveProfile()
  if (profile.role !== 'centre_admin') {
    redirect('/dashboard/requisitions?error=Only+Centre+Admins+can+review+requisitions')
  }

  const requisitionId = (formData.get('requisitionId') as string)?.trim()
  const decision = (formData.get('decision') as string)?.trim()
  const reviewerNote = (formData.get('reviewerNote') as string)?.trim() || null
  if (
    !requisitionId ||
    !['approved', 'rejected'].includes(decision) ||
    (reviewerNote && reviewerNote.length > 1000)
  ) {
    redirect('/dashboard/requisitions?error=Invalid+requisition+review')
  }

  const { data, error } = await supabase
    .from('requisitions')
    .update({
      status: decision,
      reviewer_note: reviewerNote,
      reviewed_by: profile.id,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', requisitionId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/requisitions?error=${encodeURIComponent(
        error?.message || 'Requisition was not pending or could not be found'
      )}`
    )
  }

  revalidatePath('/dashboard/requisitions')
  redirect(`/dashboard/requisitions?success=Requisition+${decision}`)
}

export async function fulfillRequisition(formData: FormData) {
  const { supabase, profile } = await getActiveProfile()
  if (profile.role !== 'centre_admin') {
    redirect('/dashboard/requisitions?error=Only+Centre+Admins+can+record+fulfilment')
  }

  const requisitionId = (formData.get('requisitionId') as string)?.trim()
  const supplierName = (formData.get('supplierName') as string)?.trim() || null
  const rawActualCost = formData.get('actualCost')
  const actualCost =
    rawActualCost === null || rawActualCost === '' ? null : Number(rawActualCost)

  if (
    !requisitionId ||
    (actualCost !== null &&
      (!Number.isFinite(actualCost) || actualCost < 0 || actualCost > 1_000_000_000)) ||
    (supplierName && supplierName.length > 160)
  ) {
    redirect('/dashboard/requisitions?error=Enter+valid+fulfilment+details')
  }

  const { data, error } = await supabase
    .from('requisitions')
    .update({
      status: 'fulfilled',
      supplier_name: supplierName,
      actual_cost: actualCost,
      fulfilled_by: profile.id,
      fulfilled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', requisitionId)
    .eq('organization_id', profile.organization_id)
    .eq('status', 'approved')
    .select('id')
    .maybeSingle()

  if (error || !data) {
    redirect(
      `/dashboard/requisitions?error=${encodeURIComponent(
        error?.message || 'Only approved requisitions can be fulfilled'
      )}`
    )
  }

  revalidatePath('/dashboard/requisitions')
  redirect('/dashboard/requisitions?success=Requisition+marked+as+fulfilled')
}
