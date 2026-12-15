'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '../../../utils/supabase/server'

export async function saveCentreBudget(formData: FormData) {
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
    redirect('/dashboard/operations?error=No+organization+linked+to+your+account')
  }

  if (profile.role !== 'centre_admin') {
    redirect(
      '/dashboard/operations?error=Only+Centre+Admins+can+allocate+departmental+budgets'
    )
  }

  const category = (formData.get('category') as string)?.trim()
  const fiscalPeriod = (formData.get('fiscalPeriod') as string)?.trim() || '2026'
  const allocatedAmount = Number(formData.get('allocatedAmount') ?? 0)
  const notes = (formData.get('notes') as string)?.trim() || null

  if (!category || Number.isNaN(allocatedAmount) || allocatedAmount < 0) {
    redirect(
      '/dashboard/operations?error=Please+select+a+valid+budget+category+and+amount'
    )
  }

  const { error } = await supabase.from('centre_budgets').upsert(
    {
      organization_id: profile.organization_id,
      category,
      fiscal_period: fiscalPeriod,
      allocated_amount: allocatedAmount,
      notes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'organization_id,category,fiscal_period' }
  )

  if (error) {
    redirect(`/dashboard/operations?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/operations')
  redirect(
    `/dashboard/operations?success=${encodeURIComponent(
      `Budget updated for ${category} (${fiscalPeriod}).`
    )}`
  )
}

export async function submitRequisition(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
    redirect('/dashboard/operations?error=No+organization+linked+to+your+account')
  }

  const requisitionType =
    (formData.get('requisitionType') as string)?.trim() ||
    'Material / Equipment'
  const budgetCategory =
    (formData.get('budgetCategory') as string)?.trim() ||
    'Clinical Equipment & Supplies'
  const title = (formData.get('title') as string)?.trim()
  const quantity = Math.max(1, Number(formData.get('quantity') || 1))
  const estimatedAmount = Math.max(
    0,
    Number(formData.get('estimatedAmount') || 0)
  )
  const urgency =
    formData.get('urgency') === 'urgent' ? 'urgent' : 'normal'
  const justification =
    (formData.get('justification') as string)?.trim() || null

  if (!title) {
    redirect('/dashboard/operations?error=Requisition+item+or+title+is+required')
  }

  const { error } = await supabase.from('requisitions').insert({
    organization_id: profile.organization_id,
    requested_by: user.id,
    requisition_type: requisitionType,
    budget_category: budgetCategory,
    title,
    quantity,
    estimated_amount: estimatedAmount,
    urgency,
    justification,
    status: 'pending',
  })

  if (error) {
    redirect(`/dashboard/operations?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/operations')
  redirect(
    '/dashboard/operations?success=Requisition+submitted+for+Centre+Admin+approval'
  )
}

export async function reviewRequisition(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'centre_admin') {
    redirect(
      '/dashboard/operations?error=Only+Centre+Admins+can+approve+or+update+requisitions'
    )
  }

  const requisitionId = (formData.get('requisitionId') as string)?.trim()
  const decision = (formData.get('decision') as string)?.trim()
  const reviewerNote =
    (formData.get('reviewerNote') as string)?.trim() || null

  const validStatuses = ['approved', 'rejected', 'fulfilled']
  if (!requisitionId || !validStatuses.includes(decision)) {
    redirect('/dashboard/operations?error=Invalid+requisition+action')
  }

  const { error } = await supabase
    .from('requisitions')
    .update({
      status: decision,
      reviewed_by: user.id,
      reviewer_note: reviewerNote,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', requisitionId)

  if (error) {
    redirect(`/dashboard/operations?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/operations')
  redirect(
    `/dashboard/operations?success=${encodeURIComponent(
      `Requisition marked as ${decision}.`
    )}`
  )
}

export async function createCentreEvent(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
    redirect('/dashboard/operations?error=No+organization+linked+to+your+account')
  }

  const title = (formData.get('title') as string)?.trim()
  const eventType =
    (formData.get('eventType') as string)?.trim() || 'Community Outreach'
  const eventDate = (formData.get('eventDate') as string)?.trim()
  const startTime = (formData.get('startTime') as string)?.trim() || null
  const location = (formData.get('location') as string)?.trim() || null
  const leadStaffId =
    (formData.get('leadStaffId') as string)?.trim() || user.id
  const budgetCategory =
    (formData.get('budgetCategory') as string)?.trim() ||
    'Community Outreach & Events'
  const estimatedBudget = Math.max(
    0,
    Number(formData.get('estimatedBudget') || 0)
  )
  const description = (formData.get('description') as string)?.trim() || null

  if (!title || !eventDate) {
    redirect('/dashboard/operations?error=Event+title+and+date+are+required')
  }

  const { error } = await supabase.from('centre_events').insert({
    organization_id: profile.organization_id,
    title,
    event_type: eventType,
    event_date: eventDate,
    start_time: startTime,
    location,
    lead_staff_id: leadStaffId,
    budget_category: budgetCategory,
    estimated_budget: estimatedBudget,
    actual_expense: 0,
    status: 'upcoming',
    description,
    created_by: user.id,
  })

  if (error) {
    redirect(`/dashboard/operations?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/operations')
  redirect('/dashboard/operations?success=Organizational+event+scheduled')
}

export async function updateCentreEventExpense(formData: FormData) {
  const supabase = await createClient()

  const eventId = (formData.get('eventId') as string)?.trim()
  const status = (formData.get('status') as string)?.trim() || 'upcoming'
  const actualExpense = Math.max(
    0,
    Number(formData.get('actualExpense') ?? 0)
  )

  if (!eventId) return

  const { error } = await supabase
    .from('centre_events')
    .update({
      status,
      actual_expense: actualExpense,
    })
    .eq('id', eventId)

  if (error) {
    redirect(`/dashboard/operations?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/dashboard/operations')
  redirect(
    '/dashboard/operations?success=Event+status+and+actual+expense+updated'
  )
}