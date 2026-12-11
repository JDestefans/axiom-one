create table public.guide_consents (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  guide_enabled boolean not null default false,
  core_enabled boolean not null default false,
  version text not null default 'guide-v1' check(version='guide-v1')
);

create table public.guide_conversations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(length(btrim(title)) between 1 and 100),
  mode text not null check(mode in ('chat','intake')),
  created_at timestamptz not null default now(),
  unique(id,client_id)
);
create index on public.guide_conversations(client_id,created_at desc);

create table public.guide_turns (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null,
  message text not null check(length(btrim(message)) between 1 and 1500),
  response jsonb not null check(jsonb_typeof(response)='object' and octet_length(response::text)<=12000),
  provider text not null check(provider in ('synthetic','openai-compatible','fallback')),
  model text not null check(length(model) between 1 and 80),
  prompt_version text not null check(prompt_version='guide-v1'),
  created_at timestamptz not null default now(),
  foreign key(conversation_id,client_id) references public.guide_conversations(id,client_id) on delete cascade
);
create index on public.guide_turns(conversation_id,created_at desc);

create table public.guide_shared_summaries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null,
  summary text not null check(length(btrim(summary)) between 1 and 1500),
  shared boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key(conversation_id,client_id) references public.guide_conversations(id,client_id) on delete cascade
);
create index on public.guide_shared_summaries(client_id,created_at desc);

create table public.guide_proposals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null,
  kind text not null check(kind in ('habit','wellness','goal_status')),
  habit text check(habit in ('sleep_routine','movement_break','journal')),
  goal_id uuid references public.vector_goals(id) on delete cascade,
  next_status text check(next_status in ('active','paused','completed')),
  recorded_on date,
  sleep_hours numeric(4,2) check(sleep_hours between 0 and 24),
  energy smallint check(energy between 1 and 5),
  mood smallint check(mood between 1 and 5),
  stress smallint check(stress between 1 and 5),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  foreign key(conversation_id,client_id) references public.guide_conversations(id,client_id) on delete cascade,
  check(
    (kind='habit' and habit is not null and num_nonnulls(goal_id,next_status,recorded_on,sleep_hours,energy,mood,stress)=0) or
    (kind='goal_status' and goal_id is not null and next_status is not null and num_nonnulls(habit,recorded_on,sleep_hours,energy,mood,stress)=0) or
    (kind='wellness' and num_nonnulls(recorded_on,sleep_hours,energy,mood,stress)=5 and num_nonnulls(habit,goal_id,next_status)=0)
  )
);
create index on public.guide_proposals(conversation_id,created_at desc);

create table public.guide_usage (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  service text not null check(service in ('guide','core')),
  requested_provider text not null check(requested_provider in ('synthetic','openai-compatible')),
  token_reservation integer not null check(token_reservation=768),
  cost_reservation_micros integer not null check(cost_reservation_micros>=0),
  created_at timestamptz not null default now()
);
alter table public.guide_turns add column usage_id uuid not null unique references public.guide_usage(id);
create index on public.guide_usage(actor_id,created_at desc);
create index on public.guide_usage(created_at desc) where cost_reservation_micros>0;

create table public.guide_action_audit (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.profiles(id),
  action text not null check(action in ('approve_habit','approve_wellness','approve_goal_status','share_summary','revoke_summary','delete_conversation')),
  resource_id uuid not null,
  created_at timestamptz not null default now()
);
create index on public.guide_action_audit(client_id,created_at desc);

-- Pricing is an upper bound per remote request and private by default.
create table axiom_private.guide_budget (
  singleton boolean primary key default true check(singleton),
  monthly_micros integer not null check(monthly_micros between 0 and 100000000),
  request_micros integer not null check(request_micros between 0 and 1000000)
);
revoke all on axiom_private.guide_budget from public,anon,authenticated;
insert into axiom_private.guide_budget(monthly_micros,request_micros) values(0,0);

do $$
declare relation text;
begin
  foreach relation in array array['guide_consents','guide_conversations','guide_turns','guide_shared_summaries','guide_proposals','guide_usage','guide_action_audit'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public,anon,authenticated',relation);
    execute format('grant select on public.%I to authenticated',relation);
  end loop;
  foreach relation in array array['guide_conversations','guide_turns','guide_proposals','guide_consents','guide_action_audit'] loop
    execute format('create policy guide_owner_read on public.%I for select to authenticated using (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id))',relation);
  end loop;
end $$;

create policy guide_consent_add on public.guide_consents for insert to authenticated
  with check(client_id=(select auth.uid()) and axiom_private.can_read_client(client_id));
create policy guide_consent_edit on public.guide_consents for update to authenticated
  using(client_id=(select auth.uid()) and axiom_private.can_read_client(client_id))
  with check(client_id=(select auth.uid()) and axiom_private.can_read_client(client_id));
grant insert(client_id,guide_enabled,core_enabled), update(guide_enabled,core_enabled) on public.guide_consents to authenticated;

-- Staff see only the CORE consent bit through the scoped access predicate below.
create function axiom_private.guide_allowed(target uuid, service_name text) returns boolean
language sql stable security definer set search_path=''
as $$
  select case
    when service_name='guide' then
      target=(select auth.uid()) and axiom_private.can_read_client(target)
      and exists(select 1 from public.guide_consents c where c.client_id=target and c.guide_enabled)
    when service_name='core' then
      target<>(select auth.uid()) and axiom_private.is_staff() and axiom_private.can_read_intelligence(target)
      and exists(select 1 from public.guide_consents c where c.client_id=target and c.core_enabled)
    else false
  end
$$;
revoke all on function axiom_private.guide_allowed(uuid,text) from public,anon,authenticated;
grant execute on function axiom_private.guide_allowed(uuid,text) to authenticated;
create function public.guide_authorized(target uuid,service_name text) returns boolean
language sql stable security invoker set search_path=''
as $$ select coalesce(axiom_private.guide_allowed(target,service_name),false) $$;
revoke all on function public.guide_authorized(uuid,text) from public,anon,authenticated;
grant execute on function public.guide_authorized(uuid,text) to authenticated;

do $$
declare relation text;
begin
  foreach relation in array array['guide_conversations','guide_proposals'] loop
    execute format('create policy guide_owner_add on public.%I for insert to authenticated with check (axiom_private.guide_allowed(client_id,''guide''))',relation);
  end loop;
end $$;
create policy guide_delete_own on public.guide_conversations for delete to authenticated
  using(client_id=(select auth.uid()) and axiom_private.can_read_client(client_id));
grant insert(client_id,title,mode),delete on public.guide_conversations to authenticated;
create policy guide_turn_add on public.guide_turns for insert to authenticated with check (
  axiom_private.guide_allowed(client_id,'guide') and exists (
    select 1 from public.guide_usage u where u.id=usage_id and u.actor_id=(select auth.uid()) and u.service='guide'
      and u.created_at>statement_timestamp()-interval '10 minutes'
      and (u.requested_provider=provider or (u.requested_provider='openai-compatible' and provider='fallback'))
  )
);
grant insert(client_id,conversation_id,message,response,provider,model,prompt_version,usage_id) on public.guide_turns to authenticated;
grant insert(client_id,conversation_id,kind,habit,goal_id,next_status,recorded_on,sleep_hours,energy,mood,stress)
  on public.guide_proposals to authenticated;

create policy summary_read on public.guide_shared_summaries for select to authenticated using (
  axiom_private.can_read_intelligence(client_id) and (client_id=(select auth.uid()) or (shared and axiom_private.is_staff()))
);
create policy summary_share on public.guide_shared_summaries for insert to authenticated
  with check(axiom_private.guide_allowed(client_id,'guide') and shared);
create policy summary_revoke on public.guide_shared_summaries for update to authenticated
  using(client_id=(select auth.uid()) and axiom_private.can_read_client(client_id) and shared)
  with check(client_id=(select auth.uid()) and axiom_private.can_read_client(client_id) and not shared);
grant insert(client_id,conversation_id,summary),update(shared) on public.guide_shared_summaries to authenticated;

create policy usage_read on public.guide_usage for select to authenticated using(actor_id=(select auth.uid()));

create function axiom_private.reserve_guide(target uuid,service_name text,provider_name text) returns uuid
language plpgsql security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
  result uuid;
  monthly_cap integer;
  charge integer := 0;
begin
  if not coalesce(axiom_private.guide_allowed(target,service_name),false) then
    raise exception 'AI access unavailable' using errcode='42501';
  end if;
  if provider_name='openai-compatible' then
    perform pg_advisory_xact_lock(hashtextextended('axiom-guide-monthly',0));
    select monthly_micros,request_micros into monthly_cap,charge from axiom_private.guide_budget where singleton;
    if charge<=0 or monthly_cap<=0 or charge+coalesce((
      select sum(u.cost_reservation_micros) from public.guide_usage u
      where u.created_at>=date_trunc('month',statement_timestamp())
    ),0)>monthly_cap then raise exception 'Remote AI budget unavailable' using errcode='P0003'; end if;
  elsif provider_name<>'synthetic' then
    raise exception 'Unknown AI provider' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,23));
  if (select count(*) from public.guide_usage u where u.actor_id=actor and u.created_at>=statement_timestamp()-interval '1 hour')>=5
    or (select coalesce(sum(u.token_reservation),0) from public.guide_usage u where u.actor_id=actor
      and u.created_at>=statement_timestamp()-interval '24 hours')+768>15360 then
    raise exception 'AI usage limit reached' using errcode='P0003';
  end if;
  insert into public.guide_usage(actor_id,service,requested_provider,token_reservation,cost_reservation_micros)
    values(actor,service_name,provider_name,768,charge) returning id into result;
  return result;
end $$;
revoke all on function axiom_private.reserve_guide(uuid,text,text) from public,anon,authenticated;
grant execute on function axiom_private.reserve_guide(uuid,text,text) to authenticated;
create function public.guide_reserve(target uuid,service_name text,provider_name text) returns uuid
language sql security invoker set search_path=''
as $$ select axiom_private.reserve_guide(target,service_name,provider_name) $$;
revoke all on function public.guide_reserve(uuid,text,text) from public,anon,authenticated;
grant execute on function public.guide_reserve(uuid,text,text) to authenticated;

create function axiom_private.apply_guide(proposal uuid) returns void
language plpgsql security definer set search_path=''
as $$
declare
  p public.guide_proposals;
  actor uuid := auth.uid();
  affected integer;
begin
  if not coalesce(axiom_private.guide_allowed(actor,'guide'),false) then
    raise exception 'GUIDE consent required' using errcode='42501';
  end if;
  select * into p from public.guide_proposals where id=proposal and client_id=actor for update;
  if not found then raise exception 'Proposal unavailable' using errcode='42501'; end if;
  if p.approved_at is not null then return; end if;
  if p.kind='habit' then
    insert into public.vector_goals(client_id,author_id,title,success_measure)
      values(actor,actor,case p.habit when 'sleep_routine' then 'Practice a wind-down routine'
        when 'movement_break' then 'Take regular movement breaks' else 'Write a brief wellness reflection' end,
        'Record whether you practiced the habit on two days this week.');
  elsif p.kind='goal_status' then
    update public.vector_goals set status=p.next_status where id=p.goal_id and client_id=actor;
    get diagnostics affected=row_count;
    if affected<>1 then raise exception 'Goal unavailable' using errcode='42501'; end if;
  elsif p.kind='wellness' then
    if p.recorded_on < current_date-28 or p.recorded_on > current_date+1 then
      raise exception 'Check the wellness date' using errcode='23514';
    end if;
    insert into public.wellness_entries(client_id,recorded_on,sleep_hours,energy,mood,stress)
      values(actor,p.recorded_on,p.sleep_hours,p.energy,p.mood,p.stress);
  else raise exception 'Invalid proposal' using errcode='23514';
  end if;
  update public.guide_proposals set approved_at=now() where id=proposal;
  insert into public.guide_action_audit(client_id,action,resource_id)
    values(actor,'approve_'||p.kind,proposal);
end $$;
revoke all on function axiom_private.apply_guide(uuid) from public,anon,authenticated;
grant execute on function axiom_private.apply_guide(uuid) to authenticated;
create function public.guide_approve(proposal uuid) returns void language sql security invoker set search_path=''
as $$ select axiom_private.apply_guide(proposal) $$;
revoke all on function public.guide_approve(uuid) from public,anon,authenticated;
grant execute on function public.guide_approve(uuid) to authenticated;

create function axiom_private.audit_guide_privacy() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is null then return null; end if;
  if tg_op='DELETE' then
    insert into public.guide_action_audit(client_id,action,resource_id) values(old.client_id,'delete_conversation',old.id);
  elsif tg_op='INSERT' then
    insert into public.guide_action_audit(client_id,action,resource_id) values(new.client_id,'share_summary',new.id);
  elsif old.shared and not new.shared then
    insert into public.guide_action_audit(client_id,action,resource_id) values(new.client_id,'revoke_summary',new.id);
  end if;
  return null;
end $$;
revoke all on function axiom_private.audit_guide_privacy() from public,anon,authenticated;
create trigger guide_summary_audit after insert or update on public.guide_shared_summaries
  for each row execute function axiom_private.audit_guide_privacy();
create trigger guide_delete_audit after delete on public.guide_conversations
  for each row execute function axiom_private.audit_guide_privacy();
