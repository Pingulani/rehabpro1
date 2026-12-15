import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Plus, Search, UserCheck } from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import { createClientRecord } from './actions'

export const instant = false

interface ClientRow {
  id: string
  client_code: string
  full_name: string
  therapy_category: string
  primary_diagnosis: string | null
  status: string
  guardian_name: string | null
  guardian_phone: string | null
  created_at: string
}

const THERAPY_CATEGORIES = [
  'All Categories',
  'Physical Therapy',
  'Occupational Therapy',
  'Speech & Language Therapy',
  'Behavioral & Developmental',
  'Neuro-Rehabilitation',
]

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    on_hold: 'bg-amber-50 text-amber-700 border-amber-200',
    discharged: 'bg-gray-100 text-gray-600 border-gray-200',
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        styles[status] || styles.active
      }`}
    >
      {status.replace('_', ' ')}
    </span>
  )
}

async function ClientsDirectoryContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    q?: string
    category?: string
    new?: string
    error?: string
  }>
}) {
  await connection()
  const params = await searchParamsPromise
  const queryText = (params.q || '').trim()
  const selectedCategory = params.category || 'All Categories'
  const showNewForm = params.new === '1'
  const errorMessage = params.error

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  let query = supabase
    .from('clients')
    .select(
      'id, client_code, full_name, therapy_category, primary_diagnosis, status, guardian_name, guardian_phone, created_at'
    )
    .order('created_at', { ascending: false })

  if (selectedCategory !== 'All Categories') {
    query = query.eq('therapy_category', selectedCategory)
  }

  if (queryText) {
    query = query.or(
      `full_name.ilike.%${queryText}%,client_code.ilike.%${queryText}%,primary_diagnosis.ilike.%${queryText}%`
    )
  }

  const { data } = await query
  const clients = (data as ClientRow[] | null) || []

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Client Records &amp; Intake
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Centralized patient profiles, guardian contacts, and clinical
            assessments.
          </p>
        </div>

        <Link
          href={showNewForm ? '/dashboard/clients' : '/dashboard/clients?new=1'}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition shadow-sm"
        >
          <Plus className="w-4 h-4" />
          {showNewForm ? 'Close Intake Form' : 'Register New Client'}
        </Link>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Register New Client Intake Form */}
      {showNewForm && (
        <div className="bg-white border border-teal-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900">
            New Client Intake Registration
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            A unique client reference code will be generated automatically.
          </p>

          <form
            action={createClientRecord}
            className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Client Full Name *
              </label>
              <input
                name="fullName"
                type="text"
                required
                placeholder="e.g. Kondwani Phiri"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Primary Therapy Program *
              </label>
              <select
                name="therapyCategory"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {THERAPY_CATEGORIES.filter((c) => c !== 'All Categories').map(
                  (category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date of Birth
              </label>
              <input
                name="dateOfBirth"
                type="date"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Gender
              </label>
              <select
                name="gender"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="">Select gender...</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Primary Diagnosis / Referral Reason
              </label>
              <input
                name="primaryDiagnosis"
                type="text"
                placeholder="e.g. Post-stroke motor rehabilitation / Delayed speech development"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Guardian / Next of Kin Name
              </label>
              <input
                name="guardianName"
                type="text"
                placeholder="e.g. Grace Phiri"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Guardian Phone Number
              </label>
              <input
                name="guardianPhone"
                type="text"
                placeholder="e.g. +265 999 000 000"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Guardian Email (for shared progress reports)
              </label>
              <input
                name="guardianEmail"
                type="email"
                placeholder="guardian@example.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Initial Clinical Summary
              </label>
              <textarea
                name="clinicalSummary"
                rows={3}
                placeholder="Key intake observations, mobility baseline, or communication goals..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="md:col-span-2 flex items-center justify-end gap-3 pt-2">
              <Link
                href="/dashboard/clients"
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900"
              >
                Cancel
              </Link>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition cursor-pointer"
              >
                Save Client Record
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search & Category Filter Bar */}
      <form
        method="GET"
        action="/dashboard/clients"
        className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            name="q"
            defaultValue={queryText}
            placeholder="Search by client name, code (CL-...), or diagnosis..."
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <select
          name="category"
          defaultValue={selectedCategory}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
        >
          {THERAPY_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium transition cursor-pointer"
        >
          Filter
        </button>
      </form>

      {/* Client Records Table */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        {clients.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-3">
              <UserCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-gray-900">
              No client records found
            </h3>
            <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
              Register your first client to begin logging intake profiles,
              clinical assessments, and shareable progress documents.
            </p>
            <Link
              href="/dashboard/clients?new=1"
              className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition"
            >
              <Plus className="w-4 h-4" />
              Register First Client
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
                  <th className="py-3.5 px-4">Client</th>
                  <th className="py-3.5 px-4">Therapy Program</th>
                  <th className="py-3.5 px-4">Primary Diagnosis</th>
                  <th className="py-3.5 px-4">Guardian Contact</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {clients.map((client) => (
                  <tr key={client.id} className="hover:bg-gray-50 transition">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-gray-900">
                        {client.full_name}
                      </p>
                      <p className="text-xs font-mono text-gray-500">
                        {client.client_code}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-gray-700">
                      {client.therapy_category}
                    </td>
                    <td className="py-3.5 px-4 text-gray-600 max-w-xs truncate">
                      {client.primary_diagnosis || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-gray-800">
                        {client.guardian_name || '—'}
                      </p>
                      {client.guardian_phone && (
                        <p className="text-xs text-gray-500">
                          {client.guardian_phone}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={client.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/dashboard/clients/${client.id}`}
                        className="inline-flex items-center px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-700 text-xs font-semibold transition"
                      >
                        Open Record
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string
    category?: string
    new?: string
    error?: string
  }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading client records...
        </div>
      }
    >
      <ClientsDirectoryContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}