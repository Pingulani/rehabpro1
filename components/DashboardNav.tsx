'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  Briefcase,
  Calendar,
  CalendarOff,
  ClipboardCheck,
  CreditCard,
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
  {
    label: 'Centre Branding',
    href: '/dashboard/branding',
    icon: Palette,
    exact: false,
  },
]

export function DashboardNav({
  accentColor = '#0d9488',
}: {
  accentColor?: string
}) {
  const pathname = usePathname()

  return (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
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
            style={
              isActive
                ? {
                    backgroundColor: `${accentColor}14`,
                    color: accentColor,
                    borderColor: `${accentColor}40`,
                  }
                : undefined
            }
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition border ${
              isActive
                ? 'font-semibold'
                : 'border-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}