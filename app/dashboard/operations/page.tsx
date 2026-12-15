import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DollarSign,
  MapPin,
  PackageCheck,
  Plus,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  createCentreEvent,
  reviewRequisition,
  saveCentreBudget,
  submitRequisition,
  updateCentreEventExpense,
} from './actions'

export const instant = false

interface StaffOption {
  id: string
  full_name: string
  role: string
}

interface BudgetRow {
  id: string
  category: string
  fiscal_period: string
  allocated_amount: number
  notes: string | null
}

interface RequisitionRow {
  id: string
  requested_by: string
  requisition_type: string
  budget_category: string
  title: string
  quantity: number
  estimated_amount: number
  urgency: string
  justification: string | null
  status: string
  reviewer_note: string | null
  created_at: string
}

interface EventRow {
  id: string
  title: string
  event_type: string
  event_date: string
  start_time: string | null
  location: string | null
  lead_staff_id: string | null
  budget_category: string
  estimated_budget: number
  actual_expense: number
  status: string
  description: string | null
}

const BUDGET_CATEGORIES = [
  'Clinical Equipment & Supplies',
  'Therapy Materials & Aids',
  'Community Outreach & Events',
  'Facility & Utilities',
  'Staff Training & Development',
  'Administration & Operations',
]

const REQUISITION_TYPES = [
  'Material / Equipment',
  'Therapy Supplies',
  'Operational Funds',
  'Facility Maintenance',
  'Outreach Logistics',
]

const EVENT_TYPES = [
  'Community Outreach',
  'Guardian & Family Workshop',
  'Mobile Screening Camp',
  'Clinical Staff Training',
  'Centre Open Day',
]

function formatMoney(amount: number) {
  return `$${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function RequisitionStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    approved: 'bg-teal-50 text-teal-700 border-teal-200',
    fulfilled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.pending
      }`}
    >
      {status}
    </span>
  )
}

function EventStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    upcoming: 'bg-teal-50 text-teal-700 border-teal-200',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.upcoming
      }`}
    >
      {status}
    </span>
  )
}

async function OperationsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    reqStatus?: string
    error?: string
    success?: string
  }>
}) {
  await connection()
  const params = await searchParamsPromise
  const reqStatusFilter = params.reqStatus || 'all'
  const errorMessage = params.error
  const successMessage = params.success

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const todayIso = new Date().toISOString().split('T')[0]

  const [
    { data: myProfile },
    { data: staffData },
    { data: budgetsData },
    { data: requisitionsData },
    { data: eventsData },
  ] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase
      .from('profiles')
      .select('id, full_name, role')
      .eq('status', 'active')
      .order('full_name', { ascending: true }),
    supabase
      .from('centre_budgets')
      .select('*')
      .order('category', { ascending: true }),
    supabase
      .from('requisitions')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('centre_events')
      .select('*')
      .order('event_date', { ascending: true }),
  ])

  const isAdmin = myProfile?.role === 'centre_admin'
  const staffList = (staffData as StaffOption[] | null) || []
  const budgets = (budgetsData as BudgetRow[] | null) || []
  const allRequisitions = (requisitionsData as RequisitionRow[] | null) || []
  const allEvents = (eventsData as EventRow[] | null) || []

  const staffMap = new Map<string, string>()
  for (const s of staffList) {
    staffMap.set(s.id, s.full_name)
  }

  // Calculate Expense vs. Budget across every category
  const allCategories = Array.from(
    new Set([...BUDGET_CATEGORIES, ...budgets.map((b) => b.category)])
  )

  const categorySummary = allCategories
    .map((category) => {
      const budgetRecord = budgets.find((b) => b.category === category)
      const allocated = Number(budgetRecord?.allocated_amount || 0)

      const approvedReqSpend = allRequisitions
        .filter(
          (r) =>
            r.budget_category === category &&
            (r.status === 'approved' || r.status === 'fulfilled')
        )
        .reduce((sum, r) => sum + Number(r.estimated_amount || 0), 0)

      const eventSpend = allEvents
        .filter(
          (e) => e.budget_category === category && e.status !== 'cancelled'
        )
        .reduce((sum, e) => sum + Number(e.actual_expense || 0), 0)

      const spent = approvedReqSpend + eventSpend
      const remaining = allocated - spent
      const utilizationPct =
        allocated > 0 ? Math.round((spent / allocated) * 100) : spent > 0 ? 100 : 0

      return {
        category,
        allocated,
        spent,
        remaining,
        utilizationPct,
        notes: budgetRecord?.notes || null,
      }
    })
    .filter((item) => item.allocated > 0 || item.spent > 0)

  const totalAllocated = categorySummary.reduce(
    (sum, item) => sum + item.allocated,
    0
  )
  const totalSpent = categorySummary.reduce((sum, item) => sum + item.spent, 0)
  const totalRemaining = totalAllocated - totalSpent

  const pendingRequisitions = allRequisitions.filter(
    (r) => r.status === 'pending'
  )
  const pendingValue = pendingRequisitions.reduce(
    (sum, r) => sum + Number(r.estimated_amount || 0),
    0
  )

  const filteredRequisitions =
    reqStatusFilter === 'all'
      ? allRequisitions
      : allRequisitions.filter((r) => r.status === reqStatusFilter)

  const upcomingEventsCount = allEvents.filter(
    (e) => e.status === 'upcoming'
  ).length

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Requisitions, Budgets &amp; Events
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Approve material and fund requisitions, track expense vs. budget,
            and coordinate centre outreach events.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium bg-white border border-gray-200 px-3.5 py-2 rounded-lg text-gray-700">
          <ClipboardCheck className="w-4 h-4 text-teal-600" />
          <span>
            Pending Approvals:{' '}
            <strong className="text-gray-900">
              {pendingRequisitions.length}
            </strong>{' '}
            ({formatMoney(pendingValue)})
          </span>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      {/* Financial & Operations KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Total Allocated Budget
          </p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {formatMoney(totalAllocated)}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">Fiscal Year 2026</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Approved &amp; Actual Spend
          </p>
          <p className="text-2xl font-bold text-teal-700 mt-1">
            {formatMoney(totalSpent)}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            Requisitions + logged event costs
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Remaining Budget
          </p>
          <p
            className={`text-2xl font-bold mt-1 ${
              totalRemaining < 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatMoney(totalRemaining)}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {totalRemaining < 0
              ? 'Over allocated budget'
              : 'Available across categories'}
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Upcoming Centre Events
          </p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {upcomingEventsCount}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {allEvents.length} total scheduled events
          </p>
        </div>
      </div>

      {/* Section 1: Budget Allocation & Expense vs. Budget Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Allocate / Update Department Budget (Centre Admin) */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-teal-600" />
            Set Departmental Budget
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">
            Allocate funds by department to monitor live requisition and event
            utilization.
          </p>

          {!isAdmin ? (
            <div className="p-4 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-600">
              Only Centre Admins can set or modify departmental budgets.
            </div>
          ) : (
            <form action={saveCentreBudget} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Budget Category *
                </label>
                <select
                  name="category"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {BUDGET_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Fiscal Period
                  </label>
                  <input
                    name="fiscalPeriod"
                    type="text"
                    defaultValue="2026"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Allocated Amount ($) *
                  </label>
                  <input
                    name="allocatedAmount"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="2500.00"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Budget Notes
                </label>
                <input
                  name="notes"
                  type="text"
                  placeholder="e.g. Annual mobility aids & physiotherapy consumables"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
              >
                Save Budget Allocation
              </button>
            </form>
          )}
        </div>

        {/* Right: Expense vs. Budget Log Bars */}
        <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              Expense vs. Budget Tracking
            </h2>
            <span className="text-xs text-gray-500">Live utilization</span>
          </div>

          {categorySummary.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 border border-dashed border-gray-200 rounded-xl">
              No departmental budgets or approved expenses logged yet. Allocate a
              budget on the left to start tracking spend.
            </div>
          ) : (
            <div className="space-y-4">
              {categorySummary.map((item) => {
                const isOver = item.spent > item.allocated
                const barWidth = Math.min(100, item.utilizationPct)

                return (
                  <div
                    key={item.category}
                    className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-gray-900">
                          {item.category}
                        </span>
                        {item.notes && (
                          <p className="text-gray-500 text-[11px]">
                            {item.notes}
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <span
                          className={`font-bold ${
                            isOver ? 'text-red-600' : 'text-gray-900'
                          }`}
                        >
                          {formatMoney(item.spent)}
                        </span>{' '}
                        <span className="text-gray-500">
                          / {formatMoney(item.allocated)} ({item.utilizationPct}
                          %)
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-gray-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isOver
                            ? 'bg-red-600'
                            : item.utilizationPct >= 80
                              ? 'bg-amber-500'
                              : 'bg-teal-600'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Material & Fund Requisitions + Approval Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Submit Requisition Form */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-teal-600" />
            New Material / Fund Requisition
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">
            Request therapy tools, clinic supplies, or operational funds.
          </p>

          <form action={submitRequisition} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Requisition Type
                </label>
                <select
                  name="requisitionType"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {REQUISITION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Priority / Urgency
                </label>
                <select
                  name="urgency"
                  defaultValue="normal"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Budget Category *
              </label>
              <select
                name="budgetCategory"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {BUDGET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Item / Fund Description *
              </label>
              <input
                name="title"
                type="text"
                required
                placeholder="e.g. Pediatric Balance Beams & Resistance Bands Set"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Quantity *
                </label>
                <input
                  name="quantity"
                  type="number"
                  min="1"
                  required
                  defaultValue="1"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Estimated Total ($) *
                </label>
                <input
                  name="estimatedAmount"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="180.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Clinical / Operational Justification
              </label>
              <textarea
                name="justification"
                rows={2}
                placeholder="Explain how these items or funds support client care or centre operations..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
            >
              Submit Requisition
            </button>
          </form>
        </div>

        {/* Right: Requisitions Feed & Admin Approvals */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All (${allRequisitions.length})` },
              {
                id: 'pending',
                label: `Pending (${allRequisitions.filter((r) => r.status === 'pending').length})`,
              },
              {
                id: 'approved',
                label: `Approved (${allRequisitions.filter((r) => r.status === 'approved').length})`,
              },
              {
                id: 'fulfilled',
                label: `Fulfilled (${allRequisitions.filter((r) => r.status === 'fulfilled').length})`,
              },
              {
                id: 'rejected',
                label: `Rejected (${allRequisitions.filter((r) => r.status === 'rejected').length})`,
              },
            ].map((tab) => (
              <Link
                key={tab.id}
                href={
                  tab.id === 'all'
                    ? '/dashboard/operations'
                    : `/dashboard/operations?reqStatus=${tab.id}`
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  reqStatusFilter === tab.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tab.label}
              </Link>
            ))}
          </div>

          {filteredRequisitions.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500">
              No requisitions in this view yet.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequisitions.map((req) => (
                <div
                  key={req.id}
                  className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-gray-900 text-sm">
                          {req.title}
                        </span>
                        <RequisitionStatusBadge status={req.status} />
                        {req.urgency === 'urgent' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full">
                            <AlertCircle className="w-3 h-3" />
                            Urgent
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-gray-600 mt-1">
                        {req.requisition_type} · Qty:{' '}
                        <strong>{req.quantity}</strong> · Budget:{' '}
                        <span className="font-medium text-gray-800">
                          {req.budget_category}
                        </span>{' '}
                        · Requested by{' '}
                        {staffMap.get(req.requested_by) || 'Staff'}
                      </p>
                    </div>

                    <span className="text-base font-bold text-teal-700">
                      {formatMoney(req.estimated_amount)}
                    </span>
                  </div>

                  {req.justification && (
                    <p className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100">
                      {req.justification}
                    </p>
                  )}

                  {req.reviewer_note && (
                    <p className="text-xs text-gray-600 italic">
                      Admin note: &ldquo;{req.reviewer_note}&rdquo;
                    </p>
                  )}

                  {/* Admin Decision & Fulfillment Controls */}
                  {isAdmin && req.status === 'pending' && (
                    <form
                      action={reviewRequisition}
                      className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        type="hidden"
                        name="requisitionId"
                        value={req.id}
                      />
                      <input
                        name="reviewerNote"
                        type="text"
                        placeholder="Optional approval or procurement note..."
                        className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          name="decision"
                          value="approved"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="submit"
                          name="decision"
                          value="rejected"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </form>
                  )}

                  {isAdmin && req.status === 'approved' && (
                    <form
                      action={reviewRequisition}
                      className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2"
                    >
                      <input
                        type="hidden"
                        name="requisitionId"
                        value={req.id}
                      />
                      <input
                        type="hidden"
                        name="reviewerNote"
                        value={req.reviewer_note || ''}
                      />
                      <span className="text-xs text-teal-700 font-medium">
                        Approved &amp; committed to budget
                      </span>
                      <button
                        type="submit"
                        name="decision"
                        value="fulfilled"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Mark Fulfilled
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Organizational & Outreach Event Scheduling */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Schedule New Centre Event */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-teal-600" />
            Schedule Centre / Outreach Event
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">
            Plan workshops, mobile screening camps, and staff training with
            budget tracking.
          </p>

          <form action={createCentreEvent} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Event Title *
              </label>
              <input
                name="title"
                type="text"
                required
                placeholder="e.g. Mzuzu Community Pediatric Screening Camp"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Event Category
                </label>
                <select
                  name="eventType"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Lead Coordinator
                </label>
                <select
                  name="leadStaffId"
                  defaultValue={user.id}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Event Date *
                </label>
                <input
                  name="eventDate"
                  type="date"
                  required
                  defaultValue={todayIso}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Start Time
                </label>
                <input
                  name="startTime"
                  type="time"
                  defaultValue="09:00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Venue / Location
                </label>
                <input
                  name="location"
                  type="text"
                  placeholder="e.g. Main Hall / Katoto Clinic"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Estimated Budget ($)
                </label>
                <input
                  name="estimatedBudget"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Budget Category
              </label>
              <select
                name="budgetCategory"
                defaultValue="Community Outreach & Events"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {BUDGET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                Event Agenda &amp; Logistics
              </label>
              <textarea
                name="description"
                rows={2}
                placeholder="Target participants, equipment needed, or transport details..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
            >
              Schedule Event
            </button>
          </form>
        </div>

        {/* Right: Organizational Events & Expense vs. Budget Log */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-base font-bold text-gray-900">
            Scheduled Centre Events &amp; Expense Logs ({allEvents.length})
          </h2>

          {allEvents.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500">
              No centre events scheduled yet. Use the form on the left to plan
              your next outreach camp or workshop.
            </div>
          ) : (
            <div className="space-y-3">
              {allEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold bg-gray-100 text-gray-800 px-2.5 py-0.5 rounded-md">
                          {ev.event_date}
                        </span>
                        {ev.start_time && (
                          <span className="text-xs text-teal-700 font-medium flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {ev.start_time.slice(0, 5)}
                          </span>
                        )}
                        <EventStatusBadge status={ev.status} />
                      </div>

                      <h3 className="text-base font-bold text-gray-900 mt-1.5">
                        {ev.title}
                      </h3>

                      <p className="text-xs text-gray-600 mt-0.5">
                        {ev.event_type} · Lead:{' '}
                        <span className="font-medium text-gray-800">
                          {(ev.lead_staff_id &&
                            staffMap.get(ev.lead_staff_id)) ||
                            'Centre Team'}
                        </span>
                        {ev.location && (
                          <span className="inline-flex items-center gap-1 ml-2 text-gray-500">
                            <MapPin className="w-3 h-3" />
                            {ev.location}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="text-right text-xs">
                      <p className="text-gray-500">
                        Est. Budget:{' '}
                        <strong className="text-gray-900">
                          {formatMoney(ev.estimated_budget)}
                        </strong>
                      </p>
                      <p className="text-teal-700 font-semibold mt-0.5">
                        Actual Spend: {formatMoney(ev.actual_expense)}
                      </p>
                    </div>
                  </div>

                  {ev.description && (
                    <p className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100">
                      {ev.description}
                    </p>
                  )}

                  {/* Log Actual Expense & Status Updater */}
                  <form
                    action={updateCentreEventExpense}
                    className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                  >
                    <input type="hidden" name="eventId" value={ev.id} />

                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                        Actual Expense ($)
                      </label>
                      <input
                        name="actualExpense"
                        type="number"
                        step="0.01"
                        min="0"
                        defaultValue={ev.actual_expense}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                        Event Status
                      </label>
                      <select
                        name="status"
                        defaultValue={ev.status}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                      >
                        <option value="upcoming">Upcoming</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        className="w-full py-1.5 px-3 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        Save Log
                      </button>
                    </div>
                  </form>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function OperationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    reqStatus?: string
    error?: string
    success?: string
  }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading requisitions, budgets &amp; events...
        </div>
      }
    >
      <OperationsContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}