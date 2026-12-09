import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { ClipboardCheck, PackageCheck, Plus } from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  createRequisition,
  fulfillRequisition,
  reviewRequisition,
} from './actions'

export const instant = false

interface RequisitionRow {
  id: string
  title: string
  requisition_type: string
  justification: string | null
  urgency: string
  quantity: number
  estimated_amount: number
  actual_cost: number | null
  status: string
  reviewer_note: string | null
  supplier_name: string | null
  fulfilled_at: string | null
  requested_by: string
  created_at: string
}

interface RequesterProfile {
  id: string
  full_name: string
}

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

function RequisitionStatus({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'border-amber-200 bg-amber-50 text-amber-800',
    approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    rejected: 'border-red-200 bg-red-50 text-red-800',
    fulfilled: 'border-teal-200 bg-teal-50 text-teal-800',
  }
  return (
    <span
      className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${styles[status] || styles.pending}`}
    >
      {status}
    </span>
  )
}

async function RequisitionsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ error?: string; success?: string }>
}) {
  await connection()
  const params = await searchParamsPromise
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (profileError || !profile?.organization_id || profile.status !== 'active') {
    redirect('/login')
  }
  const { data, error } = await supabase
    .from('requisitions')
    .select(
      'id, title, requisition_type, justification, urgency, quantity, estimated_amount, actual_cost, status, reviewer_note, supplier_name, fulfilled_at, requested_by, created_at'
    )
    .eq('organization_id', profile.organization_id)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Could not load requisitions: ${error.message}`)
  }
  const requests = (data as RequisitionRow[] | null) || []
  const requesterIds = Array.from(new Set(requests.map((request) => request.requested_by)))
  let requesterData: RequesterProfile[] = []
  if (requesterIds.length > 0) {
    const { data: profiles, error: requesterError } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', requesterIds)

    if (requesterError) {
      throw new Error(`Could not load requisition requesters: ${requesterError.message}`)
    }
    requesterData = (profiles as RequesterProfile[] | null) || []
  }
  const requesterNames = new Map(
    requesterData.map((requester) => [requester.id, requester.full_name])
  )
  const isAdmin = profile.role === 'centre_admin'

  return (
    <div className="space-y-6">
      <header>
        <p className="flex items-center gap-2 text-sm font-semibold text-teal-700">
          <ClipboardCheck className="h-4 w-4" />
          Centre operations
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">
          Requisitions
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Submit needs, review approvals, and record fulfilment and expenditure.
        </p>
      </header>

      {params.error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {params.error}
        </div>
      )}
      {params.success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {params.success}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <Plus className="h-4 w-4 text-teal-700" />
            New Requisition
          </h2>
          <form action={createRequisition} className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-gray-600">
              Request title *
              <input
                name="title"
                required
                maxLength={160}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                placeholder="e.g. Pediatric gait trainer"
              />
            </label>
            <label className="block text-xs font-semibold text-gray-600">
              Category *
              <select
                name="requestType"
                required
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900"
              >
                {REQUEST_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-gray-600">
                Quantity *
                <input
                  name="quantity"
                  type="number"
                  min="1"
                  step="1"
                  required
                  defaultValue="1"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                />
              </label>
              <label className="block text-xs font-semibold text-gray-600">
                Estimated amount (MWK) *
                <input
                  name="estimatedCost"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  defaultValue="0"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-gray-600">
              Purpose and justification *
              <textarea
                name="purpose"
                required
                maxLength={2000}
                rows={4}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                placeholder="Describe the need and the service or clients it supports."
              />
            </label>
            <button className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
              Submit for Review
            </button>
          </form>
        </section>

        <section className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">
              Request history ({requests.length})
            </h2>
            <span className="text-xs text-gray-500">
              Visible to the requester and centre administrators
            </span>
          </div>
          {requests.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
              No requisitions have been submitted yet.
            </div>
          ) : (
            requests.map((request) => {
              const status = request.fulfilled_at ? 'fulfilled' : request.status
              return (
                <article
                  key={request.id}
                  className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-gray-900">
                        {request.title}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {request.requisition_type} · Requested by{' '}
                        {requesterNames.get(request.requested_by) || 'Centre staff'} ·{' '}
                        {new Date(request.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <RequisitionStatus status={status} />
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-gray-700">
                    {request.justification || request.requisition_type}
                  </p>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-600">
                    <span>Quantity: {Number(request.quantity)}</span>
                    <span>Urgency: {request.urgency}</span>
                    <span>
                      Estimate: MWK {Number(request.estimated_amount).toLocaleString()}
                    </span>
                    {request.actual_cost !== null && (
                      <span>
                        Actual: MWK{' '}
                        {Number(request.actual_cost).toLocaleString()}
                      </span>
                    )}
                    {request.supplier_name && (
                      <span>Supplier: {request.supplier_name}</span>
                    )}
                  </div>
                  {request.reviewer_note && (
                    <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-700">
                      Review note: {request.reviewer_note}
                    </p>
                  )}

                  {isAdmin && status === 'pending' && (
                    <form
                      action={reviewRequisition}
                      className="flex flex-col gap-2 border-t border-gray-100 pt-3 sm:flex-row"
                    >
                      <input
                        type="hidden"
                        name="requisitionId"
                        value={request.id}
                      />
                      <input
                        name="reviewerNote"
                        maxLength={1000}
                        placeholder="Optional review note"
                        className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      />
                      <button
                        name="decision"
                        value="approved"
                        className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        Approve
                      </button>
                      <button
                        name="decision"
                        value="rejected"
                        className="rounded-lg bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800"
                      >
                        Reject
                      </button>
                    </form>
                  )}

                  {isAdmin && status === 'approved' && (
                    <form
                      action={fulfillRequisition}
                      className="grid gap-2 border-t border-gray-100 pt-3 sm:grid-cols-[1fr_1fr_auto]"
                    >
                      <input
                        type="hidden"
                        name="requisitionId"
                        value={request.id}
                      />
                      <input
                        name="supplierName"
                        maxLength={160}
                        placeholder="Supplier (optional)"
                        className="rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      />
                      <input
                        name="actualCost"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Actual cost (optional)"
                        className="rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      />
                      <button className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800">
                        <PackageCheck className="h-3.5 w-3.5" />
                        Mark Fulfilled
                      </button>
                    </form>
                  )}
                </article>
              )
            })
          )}
        </section>
      </div>
    </div>
  )
}

export default function RequisitionsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">
          Loading requisitions...
        </div>
      }
    >
      <RequisitionsContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}
