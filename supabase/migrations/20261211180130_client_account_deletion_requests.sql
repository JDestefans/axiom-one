create table public.client_account_deletion_requests (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  requested_at timestamptz not null default now()
);

alter table public.client_account_deletion_requests enable row level security;
revoke all on public.client_account_deletion_requests from public, anon, authenticated;
grant select on public.client_account_deletion_requests to authenticated;
grant insert(client_id) on public.client_account_deletion_requests to authenticated;

create policy own_account_deletion_request_read
  on public.client_account_deletion_requests for select to authenticated
  using (client_id = (select auth.uid()) and axiom_private.can_read_client(client_id));

create policy own_account_deletion_request_insert
  on public.client_account_deletion_requests for insert to authenticated
  with check (client_id = (select auth.uid()) and axiom_private.can_read_client(client_id));
