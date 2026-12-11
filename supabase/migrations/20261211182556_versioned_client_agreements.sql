-- This migration publishes no legal text. Approved versions are inserted by a restricted operator.
create table axiom_private.agreement_versions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{1,59}$'),
  revision integer not null check (revision > 0),
  title text not null check (length(btrim(title)) between 1 and 200),
  summary text not null check (length(btrim(summary)) between 1 and 2000),
  content text not null check (octet_length(content) between 1 and 150000),
  mandatory boolean not null,
  effective_at timestamptz not null,
  published_at timestamptz not null default transaction_timestamp(),
  owner_approval_ref text not null check (length(btrim(owner_approval_ref)) between 1 and 200),
  legal_approval_ref text not null check (length(btrim(legal_approval_ref)) between 1 and 200),
  document_sha256 text not null check (document_sha256 ~ '^[a-f0-9]{64}$'),
  unique (kind, revision),
  check (effective_at >= published_at)
);
create table axiom_private.agreement_acceptances (
  client_id uuid not null references auth.users(id) on delete cascade,
  agreement_id uuid not null references axiom_private.agreement_versions(id),
  accepted_at timestamptz not null default transaction_timestamp(),
  primary key (client_id, agreement_id)
);

alter table axiom_private.agreement_versions enable row level security;
alter table axiom_private.agreement_acceptances enable row level security;
revoke all on axiom_private.agreement_versions, axiom_private.agreement_acceptances
  from public, anon, authenticated, service_role;

create function axiom_private.finalize_agreement_version() returns trigger
language plpgsql set search_path='' as $$
begin
  new.published_at := transaction_timestamp();
  new.document_sha256 := encode(sha256(convert_to(new.content, 'UTF8')), 'hex');
  return new;
end;
$$;
create trigger agreement_version_finalize before insert
  on axiom_private.agreement_versions for each row execute function axiom_private.finalize_agreement_version();

create function axiom_private.protect_agreement_version() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'Published versions are immutable';
end;
$$;
create trigger agreement_version_immutable before update or delete
  on axiom_private.agreement_versions for each row execute function axiom_private.protect_agreement_version();

create function axiom_private.agreement_subject(target uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists (
    select 1 from auth.users u
    where u.id=target and u.email_confirmed_at is not null
      and coalesce(u.raw_app_meta_data->>'axiom_temporary_password','false') <> 'true'
      and (
        exists(select 1 from public.profiles p where p.id=target and p.role='client' and p.active)
        or (
          not exists(select 1 from public.profiles p where p.id=target)
          and exists(select 1 from public.enrollment_requests e join public.profiles p on p.id=e.consultant_id
            where e.invited_user_id=target and e.status='sent' and e.email=lower(u.email)
              and p.active and p.role in ('consultant','admin'))
        )
      )
  )
$$;

create function axiom_private.current_agreements()
returns setof axiom_private.agreement_versions
language sql stable security invoker set search_path='' as $$
  select distinct on (kind) *
  from axiom_private.agreement_versions
  where effective_at <= statement_timestamp()
  order by kind, revision desc
$$;

create function axiom_private.agreement_catalog()
returns table(id uuid, kind text, revision integer, title text, summary text, content text,
  mandatory boolean, effective_at timestamptz, document_sha256 text, accepted_at timestamptz, is_current boolean)
language sql stable security definer set search_path='' as $$
  select v.id, v.kind, v.revision, v.title, v.summary, v.content, v.mandatory, v.effective_at,
    v.document_sha256, a.accepted_at, c.id is not null
  from axiom_private.agreement_versions v
  left join axiom_private.current_agreements() c on c.id=v.id
  left join axiom_private.agreement_acceptances a on a.agreement_id=v.id and a.client_id=(select auth.uid())
  where axiom_private.agreement_subject((select auth.uid())) and (a.accepted_at is not null or c.id is not null)
  order by v.kind, v.revision desc
$$;

create function axiom_private.accept_client_agreement(agreement uuid, expected_hash text, affirmed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare client uuid := auth.uid();
begin
  if affirmed is distinct from true or not axiom_private.agreement_subject(client) then
    raise exception 'Agreement acceptance unavailable' using errcode='42501';
  end if;
  if not exists (select 1 from axiom_private.current_agreements() v
                  where v.id=agreement and v.document_sha256=expected_hash) then
    raise exception 'Agreement changed or is unavailable' using errcode='22023';
  end if;
  insert into axiom_private.agreement_acceptances(client_id, agreement_id)
  values(client, agreement) on conflict do nothing;
end;
$$;

create function axiom_private.require_client_agreements() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.role='client' and new.active and exists (
    select 1 from axiom_private.current_agreements() v
    where v.mandatory and not exists (
      select 1 from axiom_private.agreement_acceptances a where a.agreement_id=v.id and a.client_id=new.id
    )
  ) then
    raise exception 'Accept the current required agreements before activation' using errcode='42501';
  end if;
  return new;
end;
$$;
create trigger require_client_agreements before insert or update of active,role on public.profiles
  for each row execute function axiom_private.require_client_agreements();

revoke all on function axiom_private.finalize_agreement_version(), axiom_private.protect_agreement_version(), axiom_private.agreement_subject(uuid),
  axiom_private.current_agreements(), axiom_private.agreement_catalog(),
  axiom_private.accept_client_agreement(uuid,text,boolean), axiom_private.require_client_agreements()
  from public, anon, authenticated, service_role;
grant execute on function axiom_private.agreement_catalog(), axiom_private.accept_client_agreement(uuid,text,boolean) to authenticated;

create function public.agreement_catalog()
returns table(id uuid, kind text, revision integer, title text, summary text, content text,
  mandatory boolean, effective_at timestamptz, document_sha256 text, accepted_at timestamptz, is_current boolean)
language sql stable security invoker set search_path='' as $$ select * from axiom_private.agreement_catalog() $$;
create function public.accept_client_agreement(agreement uuid, expected_hash text, affirmed boolean)
returns void language sql security invoker set search_path='' as $$
  select axiom_private.accept_client_agreement(agreement,expected_hash,affirmed)
$$;
revoke all on function public.agreement_catalog(), public.accept_client_agreement(uuid,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.agreement_catalog(), public.accept_client_agreement(uuid,text,boolean) to authenticated;
