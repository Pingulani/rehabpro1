'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  Briefcase,
  Calendar,
  CalendarOff,
  ClipboardCheck,
  LayoutDashboard,
  Palette,
  Users,
} from 'lucide-react'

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
<<<<<<< HEAD
]

const UPCOMING_ITEMS = [
  { label: 'Requisitions & Events', version: 'v0.8', icon: ClipboardCheck },
=======
  {
    label: 'Requisitions & Events',
    href: '/dashboard/operations',
    icon: ClipboardCheck,
    exact: false,
  },
  {
    label: 'Payroll Management',
    href: '/dashboard/payroll',
    icon: CreditCard,
    exact: false,
  },
]

const UPCOMING_ITEMS = [
  { label: 'Centre Branding', version: 'v1.0', icon: Palette },
>>>>>>> 031cb69 (Payroll management)
]

export function DashboardNav() {
  const pathname = usePathname()

  return (
    <nav className="flex-1 px-3 py-4 space-y-1">
      <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2">
        Clinical Workspace
      </p>

      {NAV_ITEMS.map((item) => {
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
          Upcoming Modules
        </p>
        {UPCOMING_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.label}
              className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-gray-400 select-none"
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              <span className="text-[10px] font-medium bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">
                {item.version}
              </span>
            </div>
          )
        })}
      </div>
    </nav>
  )
}