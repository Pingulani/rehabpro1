import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  ImagePlus,
  Lock,
  Palette,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { createClient } from '../../../utils/supabase/server'
import {
  removeCentreLogo,
  updateCentreBranding,
  updateSubscriptionPlan,
  uploadCentreLogo,
} from './actions'

export const instant = false

interface OrgBranding {
  id: string
  name: string
  tagline: string | null
  logo_url: string | null
  primary_color: string | null
  currency_symbol: string | null
  contact_email: string | null
  contact_phone: string | null
  address: string | null
  report_header_note: string | null
  report_footer_note: string | null
  subscription_plan: string | null
  max_users: number | null
  max_clients: number | null
}

interface AuditLogRow {
  id: string
  action: string
  details: Record<string, unknown> | null
  created_at: string
  user_id: string | null
}

const COLOR_PRESETS = [
  { name: 'Clinical Teal', hex: '#0d9488' },
  { name: 'Royal Indigo', hex: '#4f46e5' },
  { name: 'Savanna Emerald', hex: '#059669' },
  { name: 'Warm Terracotta', hex: '#c2410c' },
  { name: 'Deep Navy', hex: '#1e3a8a' },
  { name: 'Charcoal Slate', hex: '#334155' },
]

const CURRENCY_OPTIONS = [
  { label: 'MWK — Malawian Kwacha', value: 'MWK ' },
  { label: '$ — US Dollar (USD)', value: '$' },
  { label: 'ZAR — South African Rand', value: 'R' },
  { label: 'GBP — British Pound (£)', value: '£' },
  { label: 'EUR — Euro (€)', value: '€' },
  { label: 'KES — Kenyan Shilling', value: 'KES ' },
]

async function BrandingContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ error?: string; success?: string }>
}) {
  await connection()
  const params = await searchParamsPromise
  const errorMessage = params.error
  const successMessage = params.success

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id, role, full_name')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id) {
    redirect('/dashboard')
  }

  const isAdmin = profile.role === 'centre_admin'

  const [
    { data: orgData },
    { count: activeStaffCount },
    { count: activeClientsCount },
    { data: auditData },
    { data: staffData },
  ] = await Promise.all([
    supabase
      .from('organizations')
      .select('*')
      .eq('id', profile.organization_id)
      .single(),
    supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', profile.organization_id)
      .eq('status', 'active'),
    supabase
      .from('clients')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', profile.organization_id),
    supabase
      .from('audit_logs')
      .select('*')
      .eq('organization_id', profile.organization_id)
      .order('created_at', { ascending: false })
      .limit(12),
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('organization_id', profile.organization_id),
  ])

  const org = orgData as OrgBranding | null
  const brandColor = org?.primary_color || '#0d9488'
  const maxUsers = org?.max_users ?? 5
  const maxClients = org?.max_clients ?? 50
  const usedUsers = activeStaffCount ?? 1
  const usedClients = activeClientsCount ?? 0

  const staffPct = Math.min(100, Math.round((usedUsers / maxUsers) * 100))
  const clientPct = Math.min(
    100,
    Math.round((usedClients / Math.max(1, maxClients)) * 100)
  )

  const staffMap = new Map<string, string>()
  for (const s of staffData || []) {
    staffMap.set(s.id, s.full_name)
  }

  const auditLogs = (auditData as AuditLogRow[] | null) || []
  const currentPlanLower = String(org?.subscription_plan || 'basic').toLowerCase()

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">
              White-Label Branding &amp; Security
            </h1>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
              v1.0.0 Production
            </span>
          </div>
          <p className="text-sm text-gray-600 mt-1">
            Customize your centre&apos;s logo, theme colors, clinical &amp;
            payroll document templates, plan limits, and security audit logs.
          </p>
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

      {/* Live White-Label Preview Banner */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4">
            {org?.logo_url ? (
              <img
                src={org.logo_url}
                alt={org.name}
                className="w-16 h-16 rounded-xl object-contain border border-gray-200 bg-white p-1.5"
              />
            ) : (
              <div
                className="w-16 h-16 rounded-xl flex items-center justify-center text-white text-2xl font-bold shadow-sm shrink-0"
                style={{ backgroundColor: brandColor }}
              >
                {(org?.name || 'R').slice(0, 1).toUpperCase()}
              </div>
            )}

            <div>
              <span
                className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full text-white mb-1"
                style={{ backgroundColor: brandColor }}
              >
                Live Workspace Identity
              </span>
              <h2 className="text-xl font-bold text-gray-900">
                {org?.name || 'RehabPro Rehabilitation Centre'}
              </h2>
              <p className="text-xs text-gray-500">
                {org?.tagline ||
                  'Comprehensive Rehabilitation & Clinical Management'}
                {org?.address ? ` · ${org.address}` : ''}
              </p>
            </div>
          </div>

          <div className="text-xs text-gray-600 space-y-1 md:text-right">
            <p>
              Currency:{' '}
              <strong className="text-gray-900">
                {org?.currency_symbol || '$'}
              </strong>
            </p>
            {org?.contact_email && <p>{org.contact_email}</p>}
            {org?.contact_phone && <p>{org.contact_phone}</p>}
          </div>
        </div>
      </div>

      {/* Section 1: Centre Logo + Brand Identity & Document Templates */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Centre Logo Upload & Subscription Plan Limits */}
        <div className="lg:col-span-5 space-y-6">
          {/* Logo Upload Card */}
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-teal-600" />
              Centre Logo &amp; Seal
            </h2>
            <p className="text-xs text-gray-500">
              Appears in your workspace sidebar, printable IEP progress reports,
              and staff payslips (PNG, JPG, WEBP, or SVG up to 2 MB).
            </p>

            {!isAdmin ? (
              <p className="text-xs text-gray-500 bg-gray-50 p-3 rounded-lg border border-gray-200">
                Only Centre Admins can upload or change the centre logo.
              </p>
            ) : (
              <>
                <form action={uploadCentreLogo} className="space-y-3">
                  <input
                    name="logoFile"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    required
                    className="block w-full text-xs text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gray-900 file:text-white hover:file:bg-gray-800 cursor-pointer"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 px-4 rounded-lg text-white text-xs font-semibold transition cursor-pointer"
                    style={{ backgroundColor: brandColor }}
                  >
                    Upload &amp; Apply Logo
                  </button>
                </form>

                {org?.logo_url && (
                  <form action={removeCentreLogo}>
                    <button
                      type="submit"
                      className="w-full py-1.5 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove Current Logo
                    </button>
                  </form>
                )}
              </>
            )}
          </div>

          {/* Subscription Plan & Capacity Limits */}
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-teal-600" />
                Subscription &amp; Capacity
              </h2>
              <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-800">
                {org?.subscription_plan || 'Basic'} Tier
              </span>
            </div>

            {/* Staff Seats Usage */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="font-medium text-gray-700">
                  Active Staff Seats
                </span>
                <span className="font-bold text-gray-900">
                  {usedUsers} / {maxUsers} ({staffPct}%)
                </span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${staffPct}%`,
                    backgroundColor: brandColor,
                  }}
                />
              </div>
            </div>

            {/* Client Records Usage */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="font-medium text-gray-700">
                  Client Records Capacity
                </span>
                <span className="font-bold text-gray-900">
                  {usedClients} /{' '}
                  {maxClients >= 100000
                    ? 'Unlimited'
                    : maxClients.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${maxClients >= 100000 ? 15 : clientPct}%`,
                    backgroundColor: brandColor,
                  }}
                />
              </div>
            </div>

            {isAdmin && (
              <form
                action={updateSubscriptionPlan}
                className="pt-3 border-t border-gray-100 space-y-2.5"
              >
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  Change Subscription Plan
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      id: 'basic',
                      name: 'Basic',
                      desc: '5 staff · 50 clients',
                    },
                    {
                      id: 'pro',
                      name: 'Pro',
                      desc: '25 staff · 500 clients',
                    },
                    {
                      id: 'enterprise',
                      name: 'Enterprise',
                      desc: '100 staff · Unlimited',
                    },
                  ].map((tier) => {
                    const isCurrent =
                      currentPlanLower.startsWith(tier.id) ||
                      (tier.id === 'pro' &&
                        currentPlanLower === 'professional')

                    return (
                      <button
                        key={tier.id}
                        type="submit"
                        name="planTier"
                        value={tier.id}
                        className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                          isCurrent
                            ? 'border-gray-900 bg-gray-900 text-white'
                            : 'border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-900'
                        }`}
                      >
                        <p className="text-xs font-bold">{tier.name}</p>
                        <p
                          className={`text-[10px] mt-0.5 ${
                            isCurrent ? 'text-gray-300' : 'text-gray-500'
                          }`}
                        >
                          {tier.desc}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right Column: White-Label Theme, Contact & Document Templates Form */}
        <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <Palette className="w-4 h-4 text-teal-600" />
            Centre Identity, Theme &amp; Document Templates
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 mb-5">
            Personalize workspace colors, regional currency, and official
            letterhead notes for IEPs and payslips.
          </p>

          {!isAdmin ? (
            <div className="p-4 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-600">
              Only Centre Admins can edit white-label branding settings.
            </div>
          ) : (
            <form action={updateCentreBranding} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Centre Name *
                  </label>
                  <input
                    name="name"
                    type="text"
                    required
                    defaultValue={org?.name || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Centre Tagline
                  </label>
                  <input
                    name="tagline"
                    type="text"
                    defaultValue={org?.tagline || ''}
                    placeholder="e.g. Empowering Mobility & Independence in Mzuzu"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              {/* Theme Color & Currency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Primary Brand Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      name="primaryColor"
                      type="color"
                      defaultValue={brandColor}
                      className="w-11 h-9 p-0.5 border border-gray-300 rounded-lg cursor-pointer bg-white"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {COLOR_PRESETS.map((preset) => (
                        <span
                          key={preset.hex}
                          title={`${preset.name} (${preset.hex})`}
                          className="w-5 h-5 rounded-full border border-black/10 inline-block"
                          style={{ backgroundColor: preset.hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Click the color swatch to pick any custom brand hex color.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Default Currency Symbol
                  </label>
                  <select
                    name="currencySymbol"
                    defaultValue={org?.currency_symbol || '$'}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Contact & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Official Email
                  </label>
                  <input
                    name="contactEmail"
                    type="email"
                    defaultValue={org?.contact_email || ''}
                    placeholder="info@mzuzurehab.org"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Phone Number
                  </label>
                  <input
                    name="contactPhone"
                    type="text"
                    defaultValue={org?.contact_phone || ''}
                    placeholder="+265 999 000 000"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                    Physical Address
                  </label>
                  <input
                    name="address"
                    type="text"
                    defaultValue={org?.address || ''}
                    placeholder="Mzuzu, Northern Region, Malawi"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              {/* Document Templates Section */}
              <div className="pt-3 border-t border-gray-100 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-teal-600" />
                  Printed Report &amp; Payslip Letterhead Templates
                </h3>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Document Header / Registration Subtitle
                  </label>
                  <input
                    name="reportHeaderNote"
                    type="text"
                    defaultValue={org?.report_header_note || ''}
                    placeholder="e.g. Registered Rehabilitation Facility · Ministry of Health Partner"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Confidentiality &amp; Sign-Off Footer Note
                  </label>
                  <textarea
                    name="reportFooterNote"
                    rows={2}
                    defaultValue={org?.report_footer_note || ''}
                    placeholder="e.g. Confidential clinical & payroll document. Authorized signature required for official release."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg text-white text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-2"
                style={{ backgroundColor: brandColor }}
              >
                <Sparkles className="w-4 h-4" />
                Save White-Label Branding &amp; Templates
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Section 2: Security Hardening Checklist & Tenant Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Production Security Checklist */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-3.5">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Multi-Tenant Security Posture
          </h2>
          <p className="text-xs text-gray-500">
            Active database and storage protections enforced across all 9
            RehabPro modules.
          </p>

          <div className="space-y-2.5 text-xs">
            {[
              {
                title: 'Strict Tenant Isolation (RLS)',
                desc: 'All 14 tables filter queries via get_my_org_id() at the PostgreSQL layer.',
              },
              {
                title: 'Instant Offboarding Revocation',
                desc: 'Offboarded staff immediately lose all read/write access across every module.',
              },
              {
                title: 'Role-Based Admin Guardrails',
                desc: 'Payroll runs, budgets, leave approvals, and branding require centre_admin.',
              },
              {
                title: 'Private Clinical File Storage',
                desc: 'Client assessments are isolated per organization in private Supabase buckets.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-gray-900">{item.title}</p>
                  <p className="text-gray-600 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Security & Governance Audit Log */}
        <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-teal-600" />
              Centre Security &amp; Audit Log
            </h2>
            <span className="text-xs text-gray-500">Latest 12 events</span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 border border-dashed border-gray-200 rounded-xl">
              <Building2 className="w-6 h-6 text-gray-400 mx-auto mb-2" />
              Save your branding settings or update a plan above to record your
              first audit log entry.
            </div>
          ) : (
            <div className="divide-y divide-gray-100 text-xs">
              {auditLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                >
                  <div>
                    <span className="font-mono font-semibold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">
                      {entry.action}
                    </span>
                    <span className="text-gray-600 ml-2">
                      by{' '}
                      <strong>
                        {(entry.user_id && staffMap.get(entry.user_id)) ||
                          'Centre Admin'}
                      </strong>
                    </span>
                  </div>
                  <span className="text-gray-400 text-[11px]">
                    {new Date(entry.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function BrandingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading white-label branding &amp; security settings...
        </div>
      }
    >
      <BrandingContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}