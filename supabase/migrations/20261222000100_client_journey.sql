create table public.journey_intake_drafts (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  priorities text check(length(priorities) <= 2000),
  routines text check(length(routines) <= 2000),
  barriers text check(length(barriers) <= 2000),
  support text check(length(support) <= 2000)
);
alter table public.journey_intake_drafts enable row level security;
revoke all on public.journey_intake_drafts from public,anon,authenticated;
grant select,insert,update(client_id,priorities,routines,barriers,support),delete on public.journey_intake_drafts to authenticated;
create policy journey_draft_owner on public.journey_intake_drafts for all to authenticated
  using (client_id=(select auth.uid()) and axiom_private.can_read_intelligence(client_id))
  with check (client_id=(select auth.uid()) and axiom_private.can_read_intelligence(client_id));

create table public.journey_transitions (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null default auth.uid() references public.profiles(id),
  phase text not null check(phase in ('discover','establish','design','execute','evolve','sustain')),
  rationale text not null check(length(btrim(rationale)) between 1 and 1500),
  review_on date,
  created_at timestamptz not null default clock_timestamp()
);
create index journey_transition_client on public.journey_transitions(client_id,id desc);
alter table public.journey_transitions enable row level security;
revoke all on public.journey_transitions from public,anon,authenticated;
grant select,insert(client_id,phase,rationale,review_on) on public.journey_transitions to authenticated;
create policy journey_transition_read on public.journey_transitions for select to authenticated
  using (axiom_private.can_read_intelligence(client_id));
create policy journey_transition_record on public.journey_transitions for insert to authenticated
  with check (axiom_private.is_staff() and axiom_private.can_read_intelligence(client_id));

create function axiom_private.verify_journey_transition() returns trigger
language plpgsql security invoker set search_path=''
as $$
begin
  if new.phase='establish' and not exists(select from public.intake_assessments where client_id=new.client_id) then
    raise exception 'Submit the intake before establishing a baseline' using errcode='23514';
  end if;
  if new.phase in ('design','execute','evolve','sustain') and not exists(
    select from (select action from public.apex_baseline_events where client_id=new.client_id
      order by created_at desc,id desc limit 1) as baseline where action in ('approve','waive','maintain')
  ) then raise exception 'Review or waive the baseline first' using errcode='23514'; end if;
  if new.phase in ('execute','evolve','sustain') and not exists(
    select from public.fuel_plans p join public.fuel_plan_decisions d on d.plan_id=p.id
    where p.client_id=new.client_id group by p.id
    having count(distinct d.actor_role) filter (where d.decision='approve')=2
      and not bool_or(d.decision='decline')
  ) then raise exception 'Record client and coach plan approval first' using errcode='23514'; end if;
  return new;
end
$$;
revoke all on function axiom_private.verify_journey_transition() from public,anon,authenticated;
create trigger journey_transition_requirements before insert on public.journey_transitions
  for each row execute function axiom_private.verify_journey_transition();

create table public.journey_assignments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null default auth.uid() references public.profiles(id),
  title text not null check(length(btrim(title)) between 1 and 100),
  purpose text not null check(length(btrim(purpose)) between 1 and 600),
  criteria text not null check(length(btrim(criteria)) between 1 and 600),
  due_on date not null,
  destination text not null check(destination in ('weekly','wellness','fuel','measurements','messages','vector')),
  priority text not null check(priority in ('focus','routine')),
  created_at timestamptz not null default clock_timestamp()
);
create index journey_assignments_client on public.journey_assignments(client_id,due_on);
alter table public.journey_assignments enable row level security;
revoke all on public.journey_assignments from public,anon,authenticated;
grant select,insert(client_id,title,purpose,criteria,due_on,destination,priority) on public.journey_assignments to authenticated;
create policy journey_assignment_read on public.journey_assignments for select to authenticated
  using (axiom_private.can_read_intelligence(client_id));
create policy journey_assignment_record on public.journey_assignments for insert to authenticated
  with check (axiom_private.is_staff() and axiom_private.can_read_intelligence(client_id));

create table public.journey_action_events (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.profiles(id) on delete cascade,
  action_key text not null,
  action_day date not null,
  status text not null check(status in ('completed','skipped','rescheduled')),
  rescheduled_for date check(rescheduled_for>action_day),
  check((status='rescheduled')=(rescheduled_for is not null)),
  created_at timestamptz not null default clock_timestamp()
);
create index journey_action_client on public.journey_action_events(client_id,action_day desc,id desc);
alter table public.journey_action_events enable row level security;
revoke all on public.journey_action_events from public,anon,authenticated;
grant select,insert(client_id,action_key,action_day,status,rescheduled_for) on public.journey_action_events to authenticated;
create policy journey_action_read on public.journey_action_events for select to authenticated using (axiom_private.can_read_intelligence(client_id));
create policy journey_action_record on public.journey_action_events for insert to authenticated
  with check (client_id=(select auth.uid()) and axiom_private.can_read_intelligence(client_id)
    and (action_key in ('wellness','nutrition','measurement','reflection','intake')
    or exists(select from public.journey_assignments a where a.id::text=action_key and a.client_id=journey_action_events.client_id and a.due_on=action_day)));
