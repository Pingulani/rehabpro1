'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  Banknote,
  Briefcase,
  Calendar,
  CalendarOff,
  ClipboardCheck,
  HeartPulse,
  LayoutDashboard,
  ContactRound,
  Users,
} from 'lucide-react'
import type { DashboardRole } from '../app/dashboard/access'
import { canAccessSection } from '../app/dashboard/access'

const NAV_ITEMS = [
  {
    label: 'Overview',
    href: '/dashboard',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    label: 'Clients & Records',
    href: '/dashboard/clients',
    icon: Users,
    exact: false,
  },
  {
    label: 'Therapy Schedule',
    href: '/dashboard/schedule',
    icon: Calendar,
    exact: false,
  },
  {
    label: 'IEPs & Progress',
    href: '/dashboard/ieps',
    icon: Activity,
    exact: false,
  },
  {
    label: 'Staff & Activity',
    href: '/dashboard/staff',
    icon: Briefcase,
    exact: false,
  },
  {
    label: 'Leave & Absence',
    href: '/dashboard/leave',
    icon: CalendarOff,
    exact: false,
  },
]

export function DashboardNav({ role }: { role: DashboardRole | null }) {
  const pathname = usePathname()
  const therapistItem = canAccessSection(role, 'therapistWorkspace')
    ? [{
        label: 'Therapist Workspace',
        href: '/dashboard/therapist',
        icon: HeartPulse,
        exact: false,
      }]
    : []
  const receptionItem = canAccessSection(role, 'receptionist')
    ? [{
        label: 'Reception Desk',
        href: '/dashboard/reception',
        icon: ContactRound,
        exact: false,
      }]
    : []
  const roleNavItems = NAV_ITEMS.filter(
    (item) =>
      (item.href !== '/dashboard/schedule' ||
        canAccessSection(role, 'schedule')) &&
      (role !== 'therapist' || item.href !== '/dashboard/staff') &&
      (role !== 'receptionist' ||
        !['/dashboard/staff', '/dashboard/ieps'].includes(item.href))
  )
  const navItems = [
    roleNavItems[0],
    ...therapistItem,
    ...receptionItem,
    ...roleNavItems.slice(1),
  ]

  return (
    <nav className="dashboard-sidebar-nav flex-1 px-3 py-4 space-y-1">
      <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2">
        Clinical Workspace
      </p>

      {navItems.map((item) => {
        const Icon = item.icon
        const isActive = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href)

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
              isActive
                ? 'bg-teal-50 text-teal-700 border border-teal-200'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        )
      })}

      <div className="pt-5">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2">
          Centre Operations
        </p>
        <Link
          href="/dashboard/requisitions"
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
            pathname.startsWith('/dashboard/requisitions')
              ? 'border border-teal-200 bg-teal-50 text-teal-700'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <ClipboardCheck className="h-4 w-4 shrink-0" />
          <span>Requisitions</span>
        </Link>
        <Link
          href="/dashboard/events"
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
            pathname.startsWith('/dashboard/events')
              ? 'border border-teal-200 bg-teal-50 text-teal-700'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Calendar className="h-4 w-4 shrink-0" />
          <span>Events &amp; Meetings</span>
        </Link>
        <Link
          href="/dashboard/payroll"
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
            pathname.startsWith('/dashboard/payroll')
              ? 'border border-teal-200 bg-teal-50 text-teal-700'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Banknote className="h-4 w-4 shrink-0" />
          <span>Payroll &amp; Payslips</span>
        </Link>
      </div>
    </nav>
  )
}