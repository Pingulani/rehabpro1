'use client'

import { ChevronRight } from 'lucide-react'
import { usePathname } from 'next/navigation'

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Overview',
  '/dashboard/clients': 'Client records',
  '/dashboard/schedule': 'Therapy schedule',
  '/dashboard/ieps': 'IEPs & progress',
  '/dashboard/staff': 'Staff & activity',
  '/dashboard/leave': 'Leave & absence',
  '/dashboard/requisitions': 'Requisitions',
  '/dashboard/events': 'Events & meetings',
}

function getPageTitle(pathname: string) {
  if (PAGE_TITLES[pathname]) {
    return PAGE_TITLES[pathname]
  }

  if (pathname.startsWith('/dashboard/clients/')) {
    return 'Client profile'
  }

  if (pathname.startsWith('/dashboard/ieps/')) {
    return 'IEP record'
  }

  if (pathname.startsWith('/dashboard/staff/')) {
    return 'Staff profile'
  }

  return 'Workspace'
}

export function DashboardHeader() {
  const pathname = usePathname()
  const pageTitle = getPageTitle(pathname)

  return (
    <header className="dashboard-toolbar">
      <nav className="dashboard-breadcrumbs" aria-label="Breadcrumb">
        <span>RehabPro workspace</span>
        <ChevronRight className="dashboard-breadcrumb-chevron" aria-hidden="true" />
        <span className="dashboard-breadcrumb-current" aria-current="page">
          {pageTitle}
        </span>
      </nav>
      <span className="dashboard-toolbar-badge">
        <span aria-hidden="true" />
        Care team portal
      </span>
    </header>
  )
}
