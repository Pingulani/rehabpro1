# RehabPro

RehabPro is a rehabilitation-centre management app built with Next.js and
Supabase. It includes client records and assessments, IEP goal tracking and
printable reports, therapy scheduling, staff and leave workflows, requisition
approvals, and centre event planning.

## Local development

Install dependencies and configure `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_ANON_KEY` in your local environment. Then run:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Database setup

The app expects the existing core tables and authentication profile setup in
Supabase. Apply the migrations in `supabase/migrations/` to the same Supabase
project in timestamp order. The clinical operations migration creates the
progress-history, employee-record, requisition, and event tables, their access
policies, and the transactional functions used for progress recording and leave
approvals. The
[`20261209150000_profile_settings.sql`](./supabase/migrations/20261209150000_profile_settings.sql)
migration adds private per-user photo storage and narrowly scoped functions
for updating personal profile fields.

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
- Follow-up and conflict information is shown in the app; email/SMS reminders
  are not configured.
- The assessment sharing flag records approval only. It does not publish or
  send a clinical document to guardians.
- Payroll, subscription billing, and secure guardian accounts are not
  implemented yet.

## Validation

```bash
npm run lint
npm run build
```
