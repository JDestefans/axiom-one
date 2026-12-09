alter table public.enrollment_requests alter column consultant_id set default auth.uid();
alter table public.enrollment_requests add constraint enrollment_email_format check (length(email) between 3 and 254 and email=lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$');
create unique index enrollment_one_open_per_consultant on public.enrollment_requests(consultant_id,email) where status in ('pending','sent');
grant insert(email) on public.enrollment_requests to authenticated;
create policy enrollment_create on public.enrollment_requests for insert to authenticated with check (consultant_id=auth.uid() and axiom_private.is_staff() and status='pending');
grant update(status) on public.enrollment_requests to authenticated;
create policy enrollment_cancel on public.enrollment_requests for update to authenticated using (consultant_id=auth.uid() and axiom_private.is_staff() and status='pending') with check (consultant_id=auth.uid() and axiom_private.is_staff() and status='revoked');
