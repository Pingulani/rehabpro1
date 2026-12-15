import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { CalendarPlus, CreditCard, BellRing, CheckCircle2 } from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  createReceptionBooking,
  createReceptionReminder,
  markReceptionReminder,
  recordReceptionPayment,
  updateReceptionBooking,
} from './actions'

export const instant = false

interface ClientRow {
  id: string
  client_code: string
  full_name: string
  guardian_phone: string | null
  guardian_email: string | null
}

interface StaffRow {
  id: string
  full_name: string
  role: string
}

interface SessionRow {
  id: string
  client_id: string
  therapist_id: string
  session_date: string
  start_time: string
  status: string
  therapy_type: string
}

interface PaymentRow {
  id: string
  client_id: string
  amount: number
  currency_code: string
  payment_method: string
  payment_reference: string | null
  received_at: string
}

interface ReminderRow {
  id: string
  client_id: string
  recipient_type: string
  channel: string
  reminder_text: string
  scheduled_for: string
  status: string
}

async function ReceptionContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ error?: string; success?: string; tab?: string }>
}) {
  await connection()
  const params = await searchParamsPromise
  const activeTab =
    params.tab === 'payments' || params.tab === 'reminders'
      ? params.tab
      : 'bookings'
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
    profile.role !== 'receptionist'
  ) {
    redirect('/dashboard')
  }

  const today = new Date().toISOString().split('T')[0]
  const [
    { data: clientsData },
    { data: staffData },
    { data: sessionsData },
    { data: paymentsData },
    { data: remindersData },
  ] = await Promise.all([
    supabase
      .from('clients')
      .select('id, client_code, full_name, guardian_phone, guardian_email')
      .eq('organization_id', profile.organization_id)
      .neq('status', 'discharged')
      .order('full_name'),
    supabase
      .from('profiles')
      .select('id, full_name, role')
      .eq('organization_id', profile.organization_id)
      .eq('status', 'active')
      .eq('role', 'therapist')
      .order('full_name'),
    supabase
      .from('therapy_sessions')
      .select('id, client_id, therapist_id, session_date, start_time, status, therapy_type')
      .eq('organization_id', profile.organization_id)
      .order('session_date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(100),
    supabase
      .from('reception_payments')
      .select('id, client_id, amount, currency_code, payment_method, payment_reference, received_at')
      .eq('organization_id', profile.organization_id)
      .order('received_at', { ascending: false })
      .limit(20),
    supabase
      .from('reception_reminders')
      .select('id, client_id, recipient_type, channel, reminder_text, scheduled_for, status')
      .eq('organization_id', profile.organization_id)
      .order('scheduled_for', { ascending: false })
      .limit(20),
  ])

  const clients = (clientsData as ClientRow[] | null) || []
  const staff = (staffData as StaffRow[] | null) || []
  const sessions = (sessionsData as SessionRow[] | null) || []
  const payments = (paymentsData as PaymentRow[] | null) || []
  const reminders = (remindersData as ReminderRow[] | null) || []
  const clientMap = new Map(clients.map((client) => [client.id, client]))
  const staffMap = new Map(staff.map((member) => [member.id, member]))
  const upcomingSessions = sessions.filter(
    (session) => session.status === 'scheduled' && session.session_date >= today
  )

  return (
    <div className="space-y-6">
      <div>
        <p className="dashboard-eyebrow">Front desk</p>
        <h1 className="text-2xl font-bold text-gray-900">Reception Desk</h1>
        <p className="text-sm text-gray-600 mt-1">
          Book appointments, receive payments, and schedule patient or doctor reminders.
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
        aria-label="Reception sections"
        className="flex flex-wrap gap-2 rounded-xl border border-gray-200 bg-white p-2 shadow-sm"
      >
        {[
          { id: 'bookings', label: 'Bookings', icon: CalendarPlus },
          { id: 'payments', label: 'Payments', icon: CreditCard },
          { id: 'reminders', label: 'Reminders', icon: BellRing },
        ].map((tab) => {
          const Icon = tab.icon
          const selected = activeTab === tab.id

          return (
            <Link
              key={tab.id}
              href={`/dashboard/reception?tab=${tab.id}`}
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

      <div className="grid grid-cols-1 gap-6">
        {activeTab === 'bookings' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <CalendarPlus className="h-5 w-5 text-teal-600" />
            Make a booking
          </h2>
          {clients.length === 0 || staff.length === 0 ? (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              Register at least one active client and clinician before making a booking.
            </p>
          ) : (
            <form action={createReceptionBooking} className="mt-4 grid gap-3 sm:grid-cols-2">
              <select name="clientId" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Select patient</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.full_name} ({client.client_code})
                  </option>
                ))}
              </select>
              <select name="therapistId" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Select clinician</option>
                {staff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.full_name}
                  </option>
                ))}
              </select>
              <input name="sessionDate" type="date" min={today} defaultValue={today} required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <input name="startTime" type="time" defaultValue="09:00" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <select name="therapyType" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option>Physical Therapy</option>
                <option>Occupational Therapy</option>
                <option>Speech &amp; Language Therapy</option>
                <option>Behavioral &amp; Developmental</option>
                <option>Neuro-Rehabilitation</option>
              </select>
              <select name="durationMinutes" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">60 minutes</option>
                <option value="90">90 minutes</option>
              </select>
              <input name="roomLocation" placeholder="Room / location" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
              <textarea name="sessionNotes" rows={2} placeholder="Preparation or booking notes" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
              <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 sm:col-span-2">
                Schedule appointment
              </button>
            </form>
          )}
        </section>
        )}

        {activeTab === 'payments' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <CreditCard className="h-5 w-5 text-teal-600" />
            Receive payment
          </h2>
          {clients.length === 0 ? (
            <p className="mt-4 text-sm text-gray-500">Register a patient to record a payment.</p>
          ) : (
            <form action={recordReceptionPayment} className="mt-4 grid gap-3 sm:grid-cols-2">
              <select name="clientId" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2">
                <option value="">Select patient</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.full_name} ({client.client_code})
                  </option>
                ))}
              </select>
              <select name="sessionId" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2">
                <option value="">No linked appointment</option>
                {sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.session_date} {session.start_time.slice(0, 5)} — {clientMap.get(session.client_id)?.full_name || 'Patient'}
                  </option>
                ))}
              </select>
              <input name="amount" type="number" min="0.01" step="0.01" required placeholder="Amount" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <select name="currencyCode" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="MWK">MWK</option>
                <option value="USD">USD</option>
              </select>
              <select name="paymentMethod" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Payment method</option>
                <option>Cash</option>
                <option>Mobile Money</option>
                <option>Bank Transfer</option>
                <option>Card</option>
                <option>Insurance</option>
              </select>
              <input name="paymentReference" placeholder="Reference" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <textarea name="notes" rows={2} placeholder="Notes" className="rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-2" />
              <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 sm:col-span-2">
                Record payment
              </button>
            </form>
          )}
        </section>
        )}

        {activeTab === 'reminders' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm xl:col-span-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <BellRing className="h-5 w-5 text-teal-600" />
            Schedule reminder
          </h2>
          <form action={createReceptionReminder} className="mt-4 grid gap-3 md:grid-cols-4">
            <select name="clientId" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">Patient</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.full_name}</option>
              ))}
            </select>
            <select name="recipientType" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="patient">Patient / guardian</option>
              <option value="doctor">Doctor / clinician</option>
            </select>
            <select name="channel" className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="SMS">SMS</option>
              <option value="Email">Email</option>
              <option value="Phone">Phone call</option>
            </select>
            <input name="scheduledFor" type="datetime-local" required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            <select name="sessionId" className="rounded-lg border border-gray-300 px-3 py-2 text-sm md:col-span-2">
              <option value="">No linked appointment</option>
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.session_date} {session.start_time.slice(0, 5)} — {clientMap.get(session.client_id)?.full_name || 'Patient'}
                </option>
              ))}
            </select>
            <textarea name="reminderText" rows={2} required placeholder="Reminder message" className="rounded-lg border border-gray-300 px-3 py-2 text-sm md:col-span-2" />
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 md:col-span-4">
              Schedule reminder
            </button>
          </form>
        </section>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6">
        {activeTab === 'bookings' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-gray-900">Today &amp; upcoming bookings</h2>
          <div className="mt-3 space-y-2">
            {upcomingSessions.length === 0 ? (
              <p className="text-sm text-gray-500">No upcoming appointments.</p>
            ) : upcomingSessions.slice(0, 12).map((session) => (
              <div key={session.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
                <div>
                  <p className="text-sm font-semibold text-gray-900">{clientMap.get(session.client_id)?.full_name || 'Patient'}</p>
                  <p className="text-xs text-gray-500">
                    {session.session_date} · {session.start_time.slice(0, 5)} · {staffMap.get(session.therapist_id)?.full_name || 'Clinician'}
                  </p>
                </div>
                <form action={updateReceptionBooking}>
                  <input type="hidden" name="sessionId" value={session.id} />
                  <select name="status" defaultValue="completed" className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs">
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="no_show">No show</option>
                  </select>
                  <button type="submit" className="ml-2 rounded-lg border border-gray-300 px-2 py-1 text-xs font-semibold text-gray-600">
                    Update
                  </button>
                </form>
              </div>
            ))}
          </div>
        </section>
        )}

        {activeTab === 'payments' && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-gray-900">Recent payments</h2>
          <div className="mt-3 space-y-2">
            {payments.length === 0 ? (
              <p className="text-sm text-gray-500">No payments recorded.</p>
            ) : payments.map((payment) => (
              <div key={payment.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
                <div>
                  <p className="text-sm font-semibold text-gray-900">{clientMap.get(payment.client_id)?.full_name || 'Patient'}</p>
                  <p className="text-xs text-gray-500">{payment.payment_method} · {new Date(payment.received_at).toLocaleString()}</p>
                </div>
                <p className="text-sm font-bold text-gray-900">{payment.currency_code} {Number(payment.amount).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </section>
        )}
      </div>

      {activeTab === 'reminders' && (
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-gray-900">Reminder queue</h2>
        <div className="mt-3 divide-y divide-gray-100">
          {reminders.length === 0 ? (
            <p className="py-3 text-sm text-gray-500">No reminders scheduled.</p>
          ) : reminders.map((reminder) => (
            <div key={reminder.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  {clientMap.get(reminder.client_id)?.full_name || 'Patient'} · {reminder.recipient_type} · {reminder.channel}
                </p>
                <p className="mt-1 text-xs text-gray-600">{reminder.reminder_text}</p>
                <p className="mt-1 text-xs text-gray-400">{new Date(reminder.scheduled_for).toLocaleString()} · {reminder.status}</p>
              </div>
              {reminder.status === 'scheduled' && (
                <div className="flex gap-2">
                  <form action={markReceptionReminder}>
                    <input type="hidden" name="reminderId" value={reminder.id} />
                    <input type="hidden" name="status" value="sent" />
                    <button type="submit" className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark sent
                    </button>
                  </form>
                  <form action={markReceptionReminder}>
                    <input type="hidden" name="reminderId" value={reminder.id} />
                    <input type="hidden" name="status" value="cancelled" />
                    <button type="submit" className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-600">
                      Cancel
                    </button>
                  </form>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
      )}
    </div>
  )
}

export default function ReceptionPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string; tab?: string }>
}) {
  return (
    <Suspense fallback={<div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Loading reception desk...</div>}>
      <ReceptionContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}
