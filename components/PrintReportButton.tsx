'use client'

import { Printer } from 'lucide-react'

export function PrintReportButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print:hidden inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 text-xs font-semibold transition cursor-pointer shadow-sm"
    >
      <Printer className="w-4 h-4 text-teal-600" />
      Print / Export Progress Report
    </button>
  )
}