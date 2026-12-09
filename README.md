# RehabPro

RehabPro is a rehabilitation-centre management app built with Next.js and
Supabase. It includes client records and assessments, IEP goal tracking and
printable reports, therapy scheduling, staff and leave workflows, requisition
approvals, and centre event planning.

## Local development

Install dependencies and configure `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_ANON_KEY` in your local environment. Centre-admin
provisioning also requires `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret.
Never prefix this key with `NEXT_PUBLIC_` or expose it to browser code. Then run:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Database setup

The app expects the existing core tables and authentication profile setup in
Supabase. Apply migrations to the same Supabase project in timestamp order. The
original clinical operations migration expects fresh requisition and event
tables; do not rerun it against a project that already has those tables. The
[`20261209150000_profile_settings.sql`](./supabase/migrations/20261209150000_profile_settings.sql)
migration adds private per-user photo storage and narrowly scoped functions
for updating personal profile fields. The
[`20261209160000_monthly_payroll.sql`](./supabase/migrations/20261209160000_monthly_payroll.sql)
migration extends the existing payroll register and adds staff-level payslip
records. The
[`20261209170000_centre_operations_compat.sql`](./supabase/migrations/20261209170000_centre_operations_compat.sql)
migration adds fulfilment fields to existing requisitions and event participant
records while preserving the original operational tables. The
[`20261209180000_staff_role_account_setup.sql`](./supabase/migrations/20261209180000_staff_role_account_setup.sql)
migration adds Finance and HR profile roles.
The
[`20261209213300_signup_subscription_tier_fix.sql`](./supabase/migrations/20261209213300_signup_subscription_tier_fix.sql)
migration fixes the new-centre signup trigger's cast to the subscription-plan
enum. The
[`20261209215000_signup_organization_slug_fix.sql`](./supabase/migrations/20261209215000_signup_organization_slug_fix.sql)
migration adds a generated unique organization slug to the same signup trigger.

Centre Administrators can create Finance, HR, and Therapist accounts from the
staff directory. They set a temporary password, which the new staff member must
replace on first sign-in. Account provisioning uses the server-only
`SUPABASE_SERVICE_ROLE_KEY`; configure it in local and deployed server
environments before using this feature.

If the clinical operations migration stops because a requisitions or events
table already exists, do not rerun it unchanged. Apply the payroll and centre
operations compatibility migrations instead; they extend existing tables and
preserve existing records.

The migrations assume the existing `organizations`, `profiles`, `iep_goals`,
and `leave_requests` tables and their referenced columns are already present.
Back up the database and verify the policies against your deployed Supabase
schema before applying them.

## Current workflow boundaries

- IEP progress updates are retained as history and can be printed with the
  progress report.
- Annual and sick leave entitlements are configured per employee; approvals
  enforce the configured calendar-year allowance.
- Requisition approval and fulfilment, and event scheduling and completion,
  are managed by centre administrators.
- Monthly payroll can be entered, approved, marked paid, and printed as payslips.
  Pay amounts and deductions are entered manually; tax, pension, attendance
  adjustments, and bank transfers are not automated.
- Follow-up and conflict information is shown in the app; email/SMS reminders
  are not configured.
- The assessment sharing flag records approval only. It does not publish or
  send a clinical document to guardians.
- Subscription billing and secure guardian accounts are not implemented yet.

## Validation

```bash
npm run lint
npm run build
```
