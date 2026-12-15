import Link from 'next/link'
import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  FileText,
  Mail,
  Phone,
  Share2,
  Stethoscope,
} from 'lucide-react'
import { createClient } from '../../../../utils/supabase/server'
import { AssessmentUploadForm } from '../../../../components/AssessmentUploadForm'
import { toggleAssessmentSharing, updateClientStatus } from '../actions'

export const instant = false

interface ClientIepSummary {
  id: string
  title: string
  status: string
  start_date: string
  review_date: string | null
}

async function ClientDetailContent({
  paramsPromise,
  searchParamsPromise,
}: {
  paramsPromise: Promise<{ id: string }>
  searchParamsPromise: Promise<{ error?: string }>
}) {
  await connection()
  const { id } = await paramsPromise
  const { error: errorMessage } = await searchParamsPromise

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const [{ data: client }, { data: assessments }, { data: iepData }] =
    await Promise.all([
    supabase.from('clients').select('*').eq('id', id).single(),
    supabase
      .from('client_assessments')
      .select('*')
      .eq('client_id', id)
      .order('assessment_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('client_ieps')
      .select('id, title, status, start_date, review_date')
      .eq('client_id', id)
      .order('created_at', { ascending: false }),
  ])

  if (!client) {
    notFound()
  }

  // Generate 1-hour secure signed URLs for private assessment attachments
  const assessmentsWithUrls = await Promise.all(
    (assessments || []).map(async (item) => {
      if (!item.attachment_path) {
        return { ...item, signedUrl: null }
      }
      const { data } = await supabase.storage
        .from('client-assessments')
        .createSignedUrl(item.attachment_path, 3600)
      return { ...item, signedUrl: data?.signedUrl || null }
    })
  )
  const iepPlans = (iepData as ClientIepSummary[] | null) || []

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/dashboard/clients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-teal-700 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Client Directory
        </Link>

        <span className="text-xs font-mono bg-gray-100 text-gray-700 px-2.5 py-1 rounded-md border border-gray-200">
          {client.client_code}
        </span>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Client Clinical Profile Header Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-5 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-gray-900">
                {client.full_name}
              </h1>
              <span className="text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full">
                {client.therapy_category}
              </span>
            </div>
            <p className="text-sm text-gray-600 mt-1 flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                {client.primary_diagnosis || 'No primary diagnosis recorded'}
              </span>
            </p>
          </div>

          {/* Case Status Switcher */}
          <form action={updateClientStatus} className="flex items-center gap-2">
            <input type="hidden" name="clientId" value={client.id} />
            <select
              name="status"
              defaultValue={client.status}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="active">Active Care</option>
              <option value="on_hold">On Hold</option>
              <option value="discharged">Discharged</option>
            </select>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              Update Status
            </button>
          </form>
        </div>

        {/* Demographics & Guardian Details */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5 text-sm">
          <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200">
            <p className="text-xs font-semibold uppercase text-gray-500">
              Demographics
            </p>
            <p className="text-gray-900 font-medium mt-1">
              {client.gender || 'Gender not specified'}
            </p>
            <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              DOB: {client.date_of_birth || 'Not recorded'}
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200">
            <p className="text-xs font-semibold uppercase text-gray-500">
              Guardian / Next of Kin
            </p>
            <p className="text-gray-900 font-medium mt-1">
              {client.guardian_name || 'Not recorded'}
            </p>
            {client.guardian_phone && (
              <p className="text-xs text-gray-600 mt-0.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                {client.guardian_phone}
              </p>
            )}
            {client.guardian_email && (
              <p className="text-xs text-gray-600 mt-0.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                {client.guardian_email}
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200">
            <p className="text-xs font-semibold uppercase text-gray-500">
              Intake Clinical Summary
            </p>
            <p className="text-gray-700 text-xs leading-relaxed mt-1">
              {client.clinical_summary || 'No intake summary notes added yet.'}
            </p>
          </div>
        </div>
      </div>

      <section className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Individualized Plans ({iepPlans.length})
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Client-linked IEPs and their next review dates.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/dashboard/ieps?new=1&clientId=${client.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Create IEP
            </Link>
            <Link
              href={`/dashboard/schedule?clientId=${client.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Schedule Session
            </Link>
          </div>
        </div>
        {iepPlans.length > 0 ? (
          <ul className="mt-4 divide-y divide-gray-100">
            {iepPlans.map((plan) => (
              <li
                key={plan.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <Link
                    href={`/dashboard/ieps/${plan.id}`}
                    className="text-sm font-semibold text-teal-700 hover:underline"
                  >
                    {plan.title}
                  </Link>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Started {plan.start_date}
                    {plan.review_date ? ` · Review ${plan.review_date}` : ''}
                  </p>
                </div>
                <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs capitalize text-gray-600">
                  {plan.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            No IEPs yet. Create a client-specific plan to begin tracking goals.
          </p>
        )}
      </section>

      {/* Two-Column Assessment Upload & Clinical History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Log Assessment & Upload Document */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900">
            New Clinical Assessment
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">
            Categorize clinical findings and attach evaluation documents.
          </p>

          <AssessmentUploadForm
            clientId={client.id}
            organizationId={client.organization_id}
          />
        </div>

        {/* Right: Assessment History & Guardian Sharing Approval */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">
              Clinical Assessments &amp; Documents ({assessmentsWithUrls.length})
            </h2>
          </div>

          {assessmentsWithUrls.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
              No assessments or clinical uploads recorded for {client.full_name}{' '}
              yet.
            </div>
          ) : (
            assessmentsWithUrls.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full">
                      {item.category}
                    </span>
                    <h3 className="text-base font-bold text-gray-900 mt-1.5">
                      {item.title}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Evaluated on {item.assessment_date}
                    </p>
                  </div>

                  {/* Guardian Document Sharing Toggle */}
                  <form action={toggleAssessmentSharing}>
                    <input type="hidden" name="assessmentId" value={item.id} />
                    <input type="hidden" name="clientId" value={client.id} />
                    <input
                      type="hidden"
                      name="nextShared"
                      value={item.shared_with_guardian ? 'false' : 'true'}
                    />
                    <button
                      type="submit"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        item.shared_with_guardian
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {item.shared_with_guardian
                        ? 'Approved for sharing'
                        : 'Internal Only'}
                    </button>
                  </form>
                </div>

                {item.clinical_notes && (
                  <p className="text-sm text-gray-700 leading-relaxed bg-gray-50 p-3 rounded-lg border border-gray-100">
                    {item.clinical_notes}
                  </p>
                )}

                {item.attachment_name && (
                  <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                    <span className="flex items-center gap-2 text-gray-700 font-medium truncate">
                      <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                      <span className="truncate">{item.attachment_name}</span>
                    </span>

                    {item.signedUrl ? (
                      <a
                        href={item.signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-teal-700 hover:underline font-semibold shrink-0 ml-3"
                      >
                        View Document
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-gray-400">File unavailable</span>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading client clinical record...
        </div>
      }
    >
      <ClientDetailContent
        paramsPromise={params}
        searchParamsPromise={searchParams}
      />
    </Suspense>
  )
}