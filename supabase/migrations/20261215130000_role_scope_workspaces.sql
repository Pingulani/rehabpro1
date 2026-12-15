drop policy if exists "Reception and admins can read payments"
  on public.reception_payments;
drop policy if exists "Reception and admins can record payments"
  on public.reception_payments;
drop policy if exists "Reception and admins can read reminders"
  on public.reception_reminders;
drop policy if exists "Reception and admins can manage reminders"
  on public.reception_reminders;

create policy "Receptionists can read payments"
  on public.reception_payments for select to authenticated
  using (
    organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role = 'receptionist'
    )
  );

create policy "Receptionists can record payments"
  on public.reception_payments for insert to authenticated
  with check (
    recorded_by = (select auth.uid())
    and organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role = 'receptionist'
    )
  );

create policy "Receptionists can read reminders"
  on public.reception_reminders for select to authenticated
  using (
    organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role = 'receptionist'
    )
  );

create policy "Receptionists can manage reminders"
  on public.reception_reminders for all to authenticated
  using (
    organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role = 'receptionist'
    )
  )
  with check (
    created_by = (select auth.uid())
    and organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role = 'receptionist'
    )
  );

drop policy if exists "Therapists can read organization checkups"
  on public.therapist_checkups;
drop policy if exists "Therapists can record checkups"
  on public.therapist_checkups;
drop policy if exists "Therapists can read organization diagnoses"
  on public.therapist_diagnoses;
drop policy if exists "Therapists can record diagnoses"
  on public.therapist_diagnoses;
drop policy if exists "Therapists can read organization reports"
  on public.therapist_reports;
drop policy if exists "Therapists can manage reports"
  on public.therapist_reports;

create policy "Therapists can read organization checkups"
  on public.therapist_checkups for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role = 'therapist'
    )
  );

create policy "Therapists can record checkups"
  on public.therapist_checkups for insert to authenticated
  with check (
    checked_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role = 'therapist'
    )
  );

create policy "Therapists can read organization diagnoses"
  on public.therapist_diagnoses for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role = 'therapist'
    )
  );

create policy "Therapists can record diagnoses"
  on public.therapist_diagnoses for insert to authenticated
  with check (
    diagnosed_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role = 'therapist'
    )
  );

create policy "Therapists can read organization reports"
  on public.therapist_reports for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role = 'therapist'
    )
  );

create policy "Therapists can manage reports"
  on public.therapist_reports for all to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role = 'therapist'
    )
  )
  with check (
    prepared_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role = 'therapist'
    )
  );
