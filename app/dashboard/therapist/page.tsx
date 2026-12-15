import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { HeartPulse, Stethoscope, FileText, UserPlus } from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  createTherapistReport,
  recordTherapistCheckup,
  recordTherapistDiagnosis,
  registerTherapistPatient,
} from './actions'

export const instant = false

async function TherapistContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ error?: string; success?: string; clientId?: string; tab?: string }>
}) {
  await connection()
  const params = await searchParamsPromise
  const activeTab =
    params.tab === 'checks' ||
    params.tab === 'diagnoses' ||
    params.tab === 'reports'
      ? params.tab
      : 'patients'
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role, status')
    .eq('id', user.id)
    .single()

  if (
    !profile?.organization_id ||
    profile.status !== 'active' ||
    profile.role !== 'therapist'
  ) {
    redirect('/dashboard')
  }

  const [
    { data: clientsData },
    { data: sessionsData },
    { data: checkupsData },
    { data: diagnosesData },
    { data: reportsData },
  ] = await Promise.all([
    supabase
      .from('clients')
      .select('id, client_code, full_name, therapy_category, primary_diagnosis')
      .eq('organization_id', profile.organization_id)
      .neq('status', 'discharged')
      .order('full_name'),
    supabase
      .from('therapy_sessions')
      .select('id, client_id, session_date, start_time, therapy_type, status')
      .eq('organization_id', profile.organization_id)
      .order('session_date', { ascending: false })
      .limit(50),
    supabase
      .from('therapist_checkups')
      .select('id, client_id, check_date, pain_level, assessment_summary')
      .eq('organization_id', profile.organization_id)
      .order('check_date', { ascending: false })
      .limit(20),
    supabase
      .from('therapist_diagnoses')
      .select('id, client_id, diagnosis_date, diagnosis_type, diagnosis')
      .eq('organization_id', profile.organization_id)
      .order('diagnosis_date', { ascending: false })
      .limit(20),
    supabase
      .from('therapist_reports')
      .select('id, client_id, report_date, report_type, title, status')
      .eq('organization_id', profile.organization_id)
      .order('report_date', { ascending: false })
      .limit(20),
  ])

  const clients = clientsData || []
  const sessions = sessionsData || []
  const checkups = checkupsData || []
  const diagnoses = diagnosesData || []
  const reports = reportsData || []
  const clientMap = new Map(clients.map((client) => [client.id, client]))
  const today = new Date().toISOString().split('T')[0]

  return (
    <div className="space-y-6">
      <div>
        <p className="dashboard-eyebrow">Clinical care</p>
        <h1 className="text-2xl font-bold text-gray-900">Therapist Workspace</h1>
        <p className="text-sm text-gray-600 mt-1">
          Register patients, conduct checks, record diagnoses, and prepare clinical reports.
        </p>
      </div>

      {params.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {params.error.replaceAll('+', ' ')}
        </div>
      )}
      {params.success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {params.success.replaceAll('+', ' ')}
        </div>
      )}

      <nav
        aria-label="Therapist workspace sections"
        className="flex flex-wrap gap-2 rounded-xl border border-gray-200 bg-white p-2 shadow-sm"
      >
        {[
          { id: 'patients', label: 'Patients', icon: UserPlus },
          { id: 'checks', label: 'Patient Checks', icon: HeartPulse },
          { id: 'diagnoses', label: 'Diagnoses', icon: Stethoscope },
          { id: 'reports', label: 'Reports', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon
          const selected = activeTab === tab.id
          return (
            <Link
              key={tab.id}
              href={`/dashboard/therapist?tab=${tab.id}`}
              aria-current={selected ? 'page' : undefined}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                selected
                  ? 'bg-teal-600 text-white'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </Link>
          )
        })}
      </nav>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {activeTab === 'patients' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <UserPlus className="h-5 w-5 text-teal-600" /> Register patient
          </h2>
          <form action={registerTherapistPatient} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input name="fullName" required minLength={2} maxLength={120} placeholder="Patient full name" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            <select name="therapyCategory" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option>Physical Therapy</option>
              <option>Occupational Therapy</option>
              <option>Speech &amp; Language Therapy</option>
              <option>Behavioral &amp; Developmental</option>
              <option>Neuro-Rehabilitation</option>
            </select>
            <input name="dateOfBirth" type="date" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            <select name="gender" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">Gender</option>
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
            <input name="primaryDiagnosis" placeholder="Primary diagnosis / referral reason" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
            <input name="guardianName" placeholder="Guardian name" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            <input name="guardianPhone" placeholder="Guardian phone" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            <input name="guardianEmail" type="email" placeholder="Guardian email" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
            <textarea name="clinicalSummary" rows={2} placeholder="Initial clinical summary" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 sm:col-span-2">
              Register patient
            </button>
          </form>
        </section>
        )}

        {activeTab === 'checks' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <HeartPulse className="h-5 w-5 text-teal-600" /> Patient check
          </h2>
          {clients.length === 0 ? (
            <p className="mt-4 text-sm text-gray-500">Register a patient before recording a check.</p>
          ) : (
            <form action={recordTherapistCheckup} className="mt-4 grid gap-3 sm:grid-cols-2">
              <select name="clientId" required defaultValue={params.clientId || ''} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Select patient</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.full_name} ({client.client_code})</option>
                ))}
              </select>
              <input name="checkDate" type="date" defaultValue={today} required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <select name="sessionId" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2">
                <option value="">No linked session</option>
                {sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.session_date} — {clientMap.get(session.client_id)?.full_name || 'Patient'}
                  </option>
                ))}
              </select>
              <input name="chiefComplaint" placeholder="Chief complaint" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
              <input name="vitalSigns" placeholder="Vital signs" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <input name="painLevel" type="number" min="0" max="10" placeholder="Pain 0–10" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <input name="mobilityStatus" placeholder="Mobility status" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
              <textarea name="observations" rows={2} placeholder="Clinical observations" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <textarea name="assessmentSummary" rows={2} placeholder="Assessment summary" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 sm:col-span-2">
                Save patient check
              </button>
            </form>
          )}
        </section>
        )}

        {activeTab === 'diagnoses' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <Stethoscope className="h-5 w-5 text-teal-600" /> Record diagnosis
          </h2>
          {clients.length === 0 ? (
            <p className="mt-4 text-sm text-gray-500">Register a patient before recording a diagnosis.</p>
          ) : (
            <form action={recordTherapistDiagnosis} className="mt-4 grid gap-3 sm:grid-cols-2">
              <select name="clientId" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Select patient</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.full_name}</option>
                ))}
              </select>
              <select name="diagnosisType" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option>Preliminary</option>
                <option>Working</option>
                <option>Confirmed</option>
              </select>
              <input name="diagnosisDate" type="date" defaultValue={today} required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <select name="checkupId" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">No linked check</option>
                {checkups.map((checkup) => (
                  <option key={checkup.id} value={checkup.id}>
                    {checkup.check_date} — {clientMap.get(checkup.client_id)?.full_name || 'Patient'}
                  </option>
                ))}
              </select>
              <input name="diagnosis" required maxLength={500} placeholder="Diagnosis" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
              <textarea name="clinicalFindings" rows={2} placeholder="Clinical findings" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <textarea name="recommendations" rows={2} placeholder="Recommendations" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 sm:col-span-2">
                Save diagnosis
              </button>
            </form>
          )}
        </section>
        )}

        {activeTab === 'reports' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <FileText className="h-5 w-5 text-teal-600" /> Clinical report
          </h2>
          {clients.length === 0 ? (
            <p className="mt-4 text-sm text-gray-500">Register a patient before preparing a report.</p>
          ) : (
            <form action={createTherapistReport} className="mt-4 grid gap-3 sm:grid-cols-2">
              <select name="clientId" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Select patient</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.full_name}</option>
                ))}
              </select>
              <select name="diagnosisId" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">No linked diagnosis</option>
                {diagnoses.map((diagnosis) => (
                  <option key={diagnosis.id} value={diagnosis.id}>
                    {diagnosis.diagnosis_date} — {diagnosis.diagnosis}
                  </option>
                ))}
              </select>
              <select name="reportType" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option>Assessment Report</option>
                <option>Progress Report</option>
                <option>Session Report</option>
                <option>Discharge Report</option>
              </select>
              <input name="reportDate" type="date" defaultValue={today} required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <input name="title" required maxLength={160} placeholder="Report title" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
              <textarea name="findings" rows={2} placeholder="Findings" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <textarea name="treatmentSummary" rows={2} placeholder="Treatment summary" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <textarea name="progressSummary" rows={2} placeholder="Progress summary" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <textarea name="nextSteps" rows={2} placeholder="Next steps" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <select name="status" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="draft">Draft</option>
                <option value="final">Final</option>
              </select>
              <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700">
                Save report
              </button>
            </form>
          )}
        </section>
        )}
      </div>

      {activeTab === 'patients' && (
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-gray-900">Registered patients</h2>
        <div className="mt-3 divide-y divide-gray-100">
          {clients.length === 0 ? (
            <p className="py-3 text-sm text-gray-500">No patients registered yet.</p>
          ) : clients.map((client) => (
            <div key={client.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">{client.full_name}</p>
                <p className="text-xs text-gray-500">{client.client_code} · {client.therapy_category}</p>
              </div>
              <p className="text-xs text-gray-600">{client.primary_diagnosis || 'No diagnosis recorded'}</p>
            </div>
          ))}
        </div>
      </section>
      )}

      {activeTab === 'checks' && (
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-gray-900">Recent patient checks</h2>
        <div className="mt-3 divide-y divide-gray-100">
          {checkups.length === 0 ? (
            <p className="py-3 text-sm text-gray-500">No patient checks recorded.</p>
          ) : checkups.map((checkup) => (
            <div key={checkup.id} className="py-3">
              <p className="text-sm font-semibold text-gray-900">{clientMap.get(checkup.client_id)?.full_name || 'Patient'} · {checkup.check_date}</p>
              <p className="mt-1 text-sm text-gray-600">{checkup.assessment_summary || 'No assessment summary'}{checkup.pain_level !== null ? ` · Pain: ${checkup.pain_level}/10` : ''}</p>
            </div>
          ))}
        </div>
      </section>
      )}

      {activeTab === 'diagnoses' && (
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-gray-900">Recent diagnoses</h2>
        <div className="mt-3 divide-y divide-gray-100">
          {diagnoses.length === 0 ? (
            <p className="py-3 text-sm text-gray-500">No diagnoses recorded.</p>
          ) : diagnoses.map((diagnosis) => (
            <div key={diagnosis.id} className="py-3">
              <p className="text-sm font-semibold text-gray-900">{diagnosis.diagnosis}</p>
              <p className="mt-1 text-xs text-gray-500">{clientMap.get(diagnosis.client_id)?.full_name || 'Patient'} · {diagnosis.diagnosis_date} · {diagnosis.diagnosis_type}</p>
            </div>
          ))}
        </div>
      </section>
      )}

      {activeTab === 'reports' && (
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-gray-900">Recent clinical reports</h2>
        <div className="mt-3 divide-y divide-gray-100">
          {reports.length === 0 ? (
            <p className="py-3 text-sm text-gray-500">No reports prepared.</p>
          ) : reports.map((report) => (
            <div key={report.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">{report.title}</p>
                <p className="text-xs text-gray-500">{clientMap.get(report.client_id)?.full_name || 'Patient'} · {report.report_type} · {report.report_date}</p>
              </div>
              <span className="text-xs font-medium capitalize text-gray-600">{report.status}</span>
            </div>
          ))}
        </div>
      </section>
      )}

    </div>
  )
}

export default function TherapistPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string; clientId?: string; tab?: string }>
}) {
  return (
    <Suspense fallback={<div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Loading therapist workspace...</div>}>
      <TherapistContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}
