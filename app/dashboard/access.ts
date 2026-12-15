export type DashboardRole =
  | 'centre_admin'
  | 'finance'
  | 'hr'
  | 'receptionist'
  | 'therapist'
  | 'staff'

export const ROLE_PERMISSIONS = {
  overview: ['centre_admin', 'finance', 'hr', 'receptionist', 'therapist', 'staff'],
  profile: ['centre_admin', 'finance', 'hr', 'receptionist', 'therapist', 'staff'],
  receptionist: ['centre_admin', 'receptionist'],
  therapistWorkspace: ['centre_admin', 'therapist'],
  clients: ['centre_admin', 'therapist'],
  schedule: ['centre_admin', 'therapist'],
  ieps: ['centre_admin', 'therapist'],
  staff: ['centre_admin', 'hr'],
  leave: ['centre_admin', 'hr', 'finance', 'therapist', 'staff'],
  requisitions: ['centre_admin', 'hr', 'finance', 'therapist', 'staff'],
  events: ['centre_admin', 'hr', 'finance', 'therapist', 'staff'],
  payroll: ['centre_admin', 'finance', 'hr', 'therapist', 'staff'],
  operations: ['centre_admin'],
  branding: ['centre_admin'],
} as const

export function canAccessSection(
  role: DashboardRole | null | undefined,
  section: keyof typeof ROLE_PERMISSIONS
) {
  if (!role) return false
  return (ROLE_PERMISSIONS[section] as readonly DashboardRole[]).includes(role)
}
