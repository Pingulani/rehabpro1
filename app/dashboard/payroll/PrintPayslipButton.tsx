'use client'

export function PrintPayslipButton({ targetId }: { targetId: string }) {
  function printPayslip() {
    const target = document.getElementById(targetId)
    if (!target) return

    target.classList.add('payroll-print-target')
    document.body.classList.add('payroll-print-mode')
    window.addEventListener(
      'afterprint',
      () => {
        target.classList.remove('payroll-print-target')
        document.body.classList.remove('payroll-print-mode')
      },
      { once: true }
    )
    window.print()
  }

  return (
    <button
      type="button"
      onClick={printPayslip}
      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
    >
      Print payslip
    </button>
  )
}
