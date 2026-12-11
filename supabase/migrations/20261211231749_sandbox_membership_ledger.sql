-- Synthetic billing isolated from live enrollment and payment processors.
create table axiom_private.sandbox_membership_plan (
  singleton boolean primary key default true check (singleton),
  amount_minor integer not null check (amount_minor between 1 and 10000000),
  currency text not null check (currency ~ '^[A-Z]{3}$')
);
create table axiom_private.sandbox_membership_events (
  event_id uuid primary key,
  client_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in
    ('renewal_paid','payment_failed','cancel_scheduled','canceled','refund_issued','complimentary')),
  occurred_at timestamptz not null,
  access_until timestamptz,
  amount_minor integer check (amount_minor between 1 and 10000000),
  currency text check (currency ~ '^[A-Z]{3}$'),
  operator_id uuid references public.profiles(id) on delete set null,
  recorded_at timestamptz not null default clock_timestamp(),
  check ((event_type in ('renewal_paid','refund_issued')) = (amount_minor is not null)),
  check ((amount_minor is null) = (currency is null)),
  check ((event_type in ('renewal_paid','cancel_scheduled','complimentary')) = (access_until is not null)),
  check (access_until is null or access_until > occurred_at)
);
create index sandbox_membership_event_history
  on axiom_private.sandbox_membership_events(client_id, occurred_at desc, recorded_at desc, event_id desc);
alter table axiom_private.sandbox_membership_plan enable row level security;
alter table axiom_private.sandbox_membership_events enable row level security;
revoke all on axiom_private.sandbox_membership_plan, axiom_private.sandbox_membership_events
  from public, anon, authenticated, service_role;

create function axiom_private.sandbox_billing_admin()
returns boolean language sql stable security invoker set search_path='' as $$
  select axiom_private.is_staff()
    and exists(select 1 from public.profiles where id=(select auth.uid()) and role='admin' and active)
$$;

create function axiom_private.record_sandbox_membership_event(
  event uuid, target uuid, kind text, effective timestamptz, period_end timestamptz default null,
  amount integer default null, event_currency text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not axiom_private.sandbox_billing_admin() then
    raise exception 'Administrator MFA required' using errcode='42501';
  end if;
  if not exists(select 1 from axiom_private.sandbox_membership_plan)
     or not exists(select 1 from public.profiles where id=target and role='client' and active)
     or effective > statement_timestamp() or effective < statement_timestamp() - interval '365 days'
     or period_end > effective + interval '1 year' then
    raise exception 'Synthetic plan or event parameters are invalid' using errcode='22023';
  end if;
  if amount is not null and not exists(
    select 1 from axiom_private.sandbox_membership_plan where currency=event_currency
      and (kind<>'renewal_paid' or amount_minor=amount)
  ) then
    raise exception 'Amount or currency differs from the synthetic plan' using errcode='22023';
  end if;
  insert into axiom_private.sandbox_membership_events(event_id,client_id,event_type,occurred_at,access_until,amount_minor,currency,operator_id)
  values(event,target,kind,effective,period_end,amount,event_currency,auth.uid())
  on conflict(event_id) do nothing;
  if not found and not exists (
    select 1 from axiom_private.sandbox_membership_events
    where event_id=event and client_id=target and event_type=kind and occurred_at=effective
      and access_until is not distinct from period_end and amount_minor is not distinct from amount
      and currency is not distinct from event_currency
  ) then
    raise exception 'Synthetic event ID already has different contents' using errcode='22023';
  end if;
end;
$$;

create function axiom_private.sandbox_membership_snapshot(target uuid)
returns table(status text, has_access boolean, access_until timestamptz)
language sql stable security invoker set search_path='' as $$
  select case
      when e.event_type='payment_failed' then 'past_due'
      when e.event_type='canceled' or e.access_until<=statement_timestamp() then 'inactive'
      when e.event_type='complimentary' then 'complimentary'
      when e.event_type='cancel_scheduled' then 'cancel_scheduled'
      else 'active' end,
    coalesce(e.access_until>statement_timestamp(),false), e.access_until
  from axiom_private.sandbox_membership_events e
  where e.client_id=target and e.event_type<>'refund_issued'
  order by e.occurred_at desc,e.recorded_at desc,e.event_id desc
  limit 1
$$;

create function axiom_private.sandbox_membership_account()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid := auth.uid();
begin
  if not exists(select 1 from public.profiles where id=owner_id and role='client' and active) then
    raise exception 'Membership account unavailable' using errcode='42501';
  end if;
  return jsonb_build_object('mode','synthetic',
    'plan',(select to_jsonb(p)-'singleton' from axiom_private.sandbox_membership_plan p),
    'membership',(select to_jsonb(m) from axiom_private.sandbox_membership_snapshot(owner_id) m),
    'events',coalesce((select jsonb_agg(to_jsonb(e) order by e.occurred_at desc) from (
      select event_id,event_type,occurred_at,access_until,amount_minor,currency
      from axiom_private.sandbox_membership_events where client_id=owner_id
      order by occurred_at desc,recorded_at desc,event_id desc limit 50
    ) e),'[]'::jsonb));
end;
$$;

create function axiom_private.sandbox_business_summary()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not axiom_private.sandbox_billing_admin() then
    raise exception 'Administrator MFA required' using errcode='42501';
  end if;
  return jsonb_build_object('mode','synthetic',
    'plan',(select to_jsonb(p)-'singleton' from axiom_private.sandbox_membership_plan p),
    'active_memberships',(select count(*) from public.profiles p
      cross join lateral axiom_private.sandbox_membership_snapshot(p.id) m where p.role='client' and p.active and m.has_access),
    'past_due',(select count(*) from public.profiles p
      cross join lateral axiom_private.sandbox_membership_snapshot(p.id) m where p.role='client' and p.active and m.status='past_due'),
    'pending_invitations',(select count(*) from public.enrollment_requests where status in ('pending','sending','sent')),
    'paid_events',(select count(*) from axiom_private.sandbox_membership_events where event_type='renewal_paid'),
    'refund_events',(select count(*) from axiom_private.sandbox_membership_events where event_type='refund_issued'));
end;
$$;

revoke all on function axiom_private.sandbox_billing_admin(), axiom_private.sandbox_membership_snapshot(uuid),
  axiom_private.sandbox_membership_account(), axiom_private.sandbox_business_summary(),
  axiom_private.record_sandbox_membership_event(uuid,uuid,text,timestamptz,timestamptz,integer,text)
  from public,anon,authenticated,service_role;
grant execute on function axiom_private.sandbox_membership_account(), axiom_private.sandbox_business_summary() to authenticated;

create function public.sandbox_membership_account() returns jsonb
language sql stable security invoker set search_path='' as $$ select axiom_private.sandbox_membership_account() $$;
create function public.sandbox_business_summary() returns jsonb
language sql stable security invoker set search_path='' as $$ select axiom_private.sandbox_business_summary() $$;
revoke all on function public.sandbox_membership_account(), public.sandbox_business_summary() from public,anon,authenticated,service_role;
grant execute on function public.sandbox_membership_account(), public.sandbox_business_summary() to authenticated;
