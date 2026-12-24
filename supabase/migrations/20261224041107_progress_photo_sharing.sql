create table axiom_private.progress_photo_pilot_clients (
  client_id uuid primary key references public.profiles(id) on delete cascade
);
alter table axiom_private.progress_photo_pilot_clients enable row level security;
revoke all on axiom_private.progress_photo_pilot_clients from public,anon,authenticated;
create function axiom_private.is_progress_photo_pilot(target uuid) returns boolean
language sql stable security definer set search_path=''
as $$
  select coalesce(axiom_private.can_read_client(target),false)
    and axiom_private.membership_classification(target)='sandbox'
    and exists(select 1 from axiom_private.progress_photo_pilot_clients p where p.client_id=target)
$$;
revoke all on function axiom_private.is_progress_photo_pilot(uuid) from public,anon,authenticated;
grant execute on function axiom_private.is_progress_photo_pilot(uuid) to authenticated;

create table public.progress_photo_shares (
  object_id uuid not null references storage.objects(id) on delete cascade,
  object_name text not null,
  client_id uuid not null references public.profiles(id) on delete cascade,
  consultant_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (object_id, consultant_id),
  check (client_id <> consultant_id)
);
create index progress_photo_shares_client on public.progress_photo_shares(client_id,created_at desc);
alter table public.progress_photo_shares enable row level security;
revoke all on public.progress_photo_shares from public,anon,authenticated;
grant select,delete,insert(object_id,object_name,client_id,consultant_id)
  on public.progress_photo_shares to authenticated;
create policy progress_photo_share_read on public.progress_photo_shares for select to authenticated using (
  client_id = (select auth.uid()) and axiom_private.can_read_client(client_id)
  or consultant_id = (select auth.uid()) and axiom_private.is_staff() and axiom_private.can_read_intelligence(client_id)
    and axiom_private.is_progress_photo_pilot(client_id)
);
-- Resolve the owner's object without re-entering its coach-read policy.
create function axiom_private.owns_progress_photo(object_uuid uuid, object_path text) returns boolean
language sql stable security definer set search_path=''
as $$
  select exists (select 1 from storage.objects o where o.id=object_uuid and o.name=object_path
    and o.bucket_id='client-progress-private'
    and (storage.foldername(o.name))[1]=(select auth.uid())::text
    and axiom_private.can_read_client((select auth.uid())))
$$;
revoke all on function axiom_private.owns_progress_photo(uuid,text) from public,anon,authenticated;
grant execute on function axiom_private.owns_progress_photo(uuid,text) to authenticated;
create policy progress_photo_share_add on public.progress_photo_shares for insert to authenticated with check (
  client_id = (select auth.uid()) and axiom_private.can_read_client(client_id)
  and exists (select 1 from public.client_assignments a where a.client_id=progress_photo_shares.client_id
    and a.consultant_id=progress_photo_shares.consultant_id and a.active)
  and exists (select 1 from public.sharing_consents c where c.client_id=progress_photo_shares.client_id and c.granted)
  and exists (select 1 from public.client_intelligence_consents c where c.client_id=progress_photo_shares.client_id and c.granted)
  and axiom_private.is_progress_photo_pilot(client_id)
  and axiom_private.owns_progress_photo(object_id,object_name)
);
create policy progress_photo_share_remove on public.progress_photo_shares for delete to authenticated
  using (client_id = (select auth.uid()) and axiom_private.can_read_client(client_id));
-- Give a client enough information to recognize the coach they are sharing with.
create function public.progress_photo_coaches() returns table (id uuid, display_name text)
language sql stable security definer set search_path=''
as $$
  select p.id,p.display_name from public.client_assignments a
  join public.profiles p on p.id=a.consultant_id
  where a.client_id=(select auth.uid()) and a.active
    and p.active and p.role in ('consultant','admin')
    and axiom_private.is_progress_photo_pilot(a.client_id)
  order by p.display_name,p.id
$$;
revoke all on function public.progress_photo_coaches() from public,anon,authenticated;
grant execute on function public.progress_photo_coaches() to authenticated;
