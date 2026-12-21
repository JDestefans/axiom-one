create table public.apex_baseline_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null default auth.uid() references public.profiles(id),
  action text not null check (action in ('start','extend','restart','waive','review','approve','reassess','maintain')),
  starts_on date not null,
  ends_on date not null check (ends_on - starts_on between 13 and 55),
  rationale text not null check (length(btrim(rationale)) between 1 and 1500),
  created_at timestamptz not null default now()
);
create index on public.apex_baseline_events (client_id, created_at desc, id);
alter table public.apex_baseline_events enable row level security;
revoke all on public.apex_baseline_events from public,anon,authenticated;
grant select,insert(client_id,action,starts_on,ends_on,rationale) on public.apex_baseline_events to authenticated;
create policy apex_baseline_read on public.apex_baseline_events for select to authenticated
  using (axiom_private.can_read_fuel(client_id));
create policy apex_baseline_record on public.apex_baseline_events for insert to authenticated
  with check (
    axiom_private.can_read_fuel(client_id)
    and axiom_private.is_staff()
    and client_id <> (select auth.uid())
    and starts_on <= current_date + 1
    and (action not in ('start','restart','reassess') or ends_on - starts_on = 13)
    and (action not in ('review','approve','maintain') or ends_on <= current_date)
  );

create or replace function public.fuel_daily_totals(target uuid, since date, through date)
returns table(logged_on date,kcal numeric,protein_g numeric,carbs_g numeric,fat_g numeric,fiber_g numeric,
  water_ml numeric,sodium_mg numeric,potassium_mg numeric,magnesium_mg numeric)
language sql stable security invoker set search_path=''
as $$
  select e.logged_on,sum(e.kcal),sum(e.protein_g),sum(e.carbs_g),sum(e.fat_g),sum(e.fiber_g),
    sum(e.water_ml),sum(e.sodium_mg),sum(e.potassium_mg),sum(e.magnesium_mg)
  from public.fuel_entries e
  where e.client_id=target and e.logged_on between since and through and through-since between 0 and 55
  group by e.logged_on order by e.logged_on desc
$$;

create function axiom_private.validate_apex_baseline_event() returns trigger
language plpgsql security invoker set search_path=''
as $$
declare previous public.apex_baseline_events%rowtype;
begin
  if current_user <> 'authenticated' then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.client_id::text, 410));
  select * into previous from public.apex_baseline_events
    where client_id=new.client_id order by created_at desc,id desc limit 1;
  if new.action='start' and previous.id is null
    or new.action='waive' and (previous.id is null or previous.action in ('start','extend','restart','review','reassess'))
    or new.action='restart' and previous.action in ('start','extend','restart','review','reassess')
    or new.action='reassess' and previous.action in ('waive','approve','maintain') then
    if new.starts_on not between current_date - 1 and current_date + 1
      and new.action <> 'waive' then raise exception 'Choose the current baseline start date'; end if;
    return new;
  end if;
  if new.starts_on=previous.starts_on and (
    new.action='extend' and previous.action in ('start','extend','restart','reassess') and new.ends_on>previous.ends_on
    or new.ends_on=previous.ends_on and (
      new.action='review' and previous.action in ('start','extend','restart','reassess')
      or new.action='approve' and previous.action='review'
      or new.action='maintain' and previous.action in ('approve','waive','maintain')
    )
  ) then return new; end if;
  raise exception 'Invalid APEX baseline transition' using errcode='23514';
end
$$;
revoke all on function axiom_private.validate_apex_baseline_event() from public,anon,authenticated;
create trigger validate_apex_baseline before insert on public.apex_baseline_events
  for each row execute function axiom_private.validate_apex_baseline_event();

create policy apex_baseline_required on public.fuel_plans as restrictive for insert to authenticated
  with check (coalesce((
    select action from public.apex_baseline_events where client_id=fuel_plans.client_id
    order by created_at desc,id desc limit 1
  ) in ('approve','waive','maintain'),false));
