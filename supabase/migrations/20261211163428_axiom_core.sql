create table public.core_case_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  consultant_id uuid not null default auth.uid() references public.profiles(id),
  kind text not null check(kind in ('note','task','observation','recommendation')),
  origin text not null default 'manual' check(origin in ('manual','core')),
  title text not null check(length(btrim(title)) between 1 and 160),
  body text not null check(length(btrim(body)) between 1 and 3000),
  due_on date,
  source_table text,
  source_ref text check(length(source_ref)<=100),
  education_topic text check(education_topic in ('wellness_log','meal_log','goal_checkin','prepare_questions')),
  state text not null default 'pending' check(state in ('pending','approved','dismissed','deferred')),
  created_at timestamptz not null default now(),
  unique(id,client_id,consultant_id),
  check((kind='recommendation')=(education_topic is not null)),
  check((source_table is null)=(source_ref is null)),
  check(source_table in ('vector_goals','weekly_checkins','wellness_entries','protocol_entries','protocol_logs','bio_observations',
    'bio_reports','fuel_checkins','fuel_plans','body_measurements','client_messages','intake_assessments','optimization_assessments')),
  check(origin<>'core' or (kind='observation' and source_table is not null))
);
create index on public.core_case_items(consultant_id,client_id,created_at desc);
create index on public.core_case_items(consultant_id,due_on) where state in ('pending','deferred');

create table public.core_decisions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null,
  client_id uuid not null,
  consultant_id uuid not null,
  decision text not null check(decision in ('approve','modify','dismiss','defer')),
  rationale text not null check(length(btrim(rationale)) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key(item_id,client_id,consultant_id) references public.core_case_items(id,client_id,consultant_id) on delete cascade
);

create table public.core_client_guidance (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  consultant_id uuid not null,
  item_id uuid not null unique,
  topic text not null check(topic in ('wellness_log','meal_log','goal_checkin','prepare_questions')),
  created_at timestamptz not null default now(),
  foreign key(item_id,client_id,consultant_id) references public.core_case_items(id,client_id,consultant_id) on delete cascade
);
create index on public.core_client_guidance(client_id,created_at desc);

do $$
declare relation text;
begin
  foreach relation in array array['core_case_items','core_decisions','core_client_guidance'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public,anon,authenticated',relation);
    execute format('grant select on public.%I to authenticated',relation);
  end loop;
end $$;
create policy core_case_read on public.core_case_items for select to authenticated using (
  consultant_id=(select auth.uid()) and axiom_private.guide_allowed(client_id,'core')
);
create policy core_case_add on public.core_case_items for insert to authenticated with check (
  consultant_id=(select auth.uid()) and axiom_private.guide_allowed(client_id,'core')
);
grant insert(client_id,kind,origin,title,body,due_on,source_table,source_ref,education_topic)
  on public.core_case_items to authenticated;
create policy core_decision_read on public.core_decisions for select to authenticated using (
  consultant_id=(select auth.uid()) and axiom_private.guide_allowed(client_id,'core')
);
create policy core_guidance_read on public.core_client_guidance for select to authenticated using (
  (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id))
  or (consultant_id=(select auth.uid()) and axiom_private.guide_allowed(client_id,'core'))
);

create function axiom_private.decide_core_item(target uuid, choice text, reason text, replacement text default null, followup date default null)
returns void language plpgsql security definer set search_path=''
as $$
declare
  item public.core_case_items;
begin
  select * into item from public.core_case_items where id=target and consultant_id=auth.uid() for update;
  if not found or not coalesce(axiom_private.guide_allowed(item.client_id,'core'),false) then
    raise exception 'Case record unavailable' using errcode='42501';
  end if;
  if length(btrim(coalesce(reason,''))) not between 1 and 1000 then
    raise exception 'A decision rationale is required' using errcode='23514';
  end if;
  if item.kind='note' or item.state not in ('pending','deferred') then
    raise exception 'This case item cannot be changed' using errcode='23514';
  end if;
  case choice
    when 'approve' then
      update public.core_case_items set state='approved' where id=target;
      if item.kind='recommendation' then
        insert into public.core_client_guidance(client_id,consultant_id,item_id,topic)
          values(item.client_id,item.consultant_id,target,item.education_topic);
      end if;
    when 'modify' then
      if length(btrim(coalesce(replacement,''))) not between 1 and 3000 then
        raise exception 'Enter updated review text' using errcode='23514';
      end if;
      update public.core_case_items set body=btrim(replacement),state='pending' where id=target;
    when 'dismiss' then update public.core_case_items set state='dismissed' where id=target;
    when 'defer' then
      if followup is null or followup<current_date then raise exception 'Choose a future follow-up date' using errcode='23514'; end if;
      update public.core_case_items set state='deferred',due_on=followup where id=target;
    else raise exception 'Unsupported decision' using errcode='23514';
  end case;
  insert into public.core_decisions(item_id,client_id,consultant_id,decision,rationale)
  values(target,item.client_id,item.consultant_id,choice,btrim(reason));
end $$;
revoke all on function axiom_private.decide_core_item(uuid,text,text,text,date) from public,anon,authenticated;
grant execute on function axiom_private.decide_core_item(uuid,text,text,text,date) to authenticated;

create function public.core_decide_item(target uuid, choice text, reason text, replacement text default null, followup date default null)
returns void language sql security invoker set search_path=''
as $$ select axiom_private.decide_core_item(target,choice,reason,replacement,followup) $$;
revoke all on function public.core_decide_item(uuid,text,text,text,date) from public,anon,authenticated;
grant execute on function public.core_decide_item(uuid,text,text,text,date) to authenticated;

create function public.core_staff_ready() returns boolean
language sql stable security invoker set search_path=''
as $$ select axiom_private.is_staff() $$;
revoke all on function public.core_staff_ready() from public,anon,authenticated;
grant execute on function public.core_staff_ready() to authenticated;

create function public.core_case_access(target uuid) returns table(client_id uuid)
language sql stable security invoker set search_path=''
as $$ select target where axiom_private.guide_allowed(target,'core') $$;
revoke all on function public.core_case_access(uuid) from public,anon,authenticated;
grant execute on function public.core_case_access(uuid) to authenticated;

create function public.core_portfolio()
returns table(client_id uuid,display_name text,assessment_due date,weekly_checkins bigint,
  symptom_reports bigint,unread_messages bigint,lab_reports bigint,pending_actions bigint,
  goal_milestones bigint,nutrition_complete bigint,nutrition_in_target bigint,last_activity timestamptz)
language sql stable security invoker set search_path=''
as $$
  with permitted as (
    select p.id,p.display_name from public.profiles p
      where p.role='client' and p.active and axiom_private.guide_allowed(p.id,'core')
  ),
  review as (select * from public.client_review_priorities()),
  labs as (select * from public.bio_review_queue()),
  nutrition as (select * from public.fuel_review_queue())
  select p.id,p.display_name,(coalesce(intake.latest::date,current_date-90)+90),
    coalesce(review.checkins,0),coalesce(review.side_effect_reports,0)+coalesce(nutrition.symptom_checkins,0),
    coalesce(review.messages,0),
    (select count(*) from labs where labs.client_id=p.id),
    (select count(*) from public.core_case_items c where c.client_id=p.id and c.kind<>'note'
      and c.state in ('pending','deferred') and (c.due_on is null or c.due_on<=current_date+7))
      +coalesce(nutrition.pending_plans,0),
    (select count(*) from public.vector_goals g where g.client_id=p.id and g.status in ('active','proposed')
      and g.target_date<=current_date+7),
    coalesce(adherence.complete,0),coalesce(adherence.in_target,0),
    greatest(review.latest_at,intake.latest,nutrition.latest_at,
      (select max(created_at) from public.vector_goals where client_id=p.id),
      (select max(last_confirmed_at) from labs where labs.client_id=p.id))
  from permitted p
  left join review on review.client_id=p.id
  left join nutrition on nutrition.client_id=p.id
  left join lateral(
    select max(i.submitted_at) latest from public.intake_assessments i where i.client_id=p.id
  ) intake on true
  left join lateral(
    select count(*) as complete,
      count(*) filter(where approved.kcal is not null and abs(t.kcal-approved.kcal)<=approved.kcal*0.1) as in_target
    from public.fuel_daily_totals(p.id,current_date-29,current_date) t
    join public.fuel_checkins w on w.client_id=p.id and w.logged_on=t.logged_on and w.complete_log and t.kcal>0
    left join lateral(
      select f.kcal from public.fuel_plans f where f.client_id=p.id and f.created_at::date<=t.logged_on
        and exists(select 1 from public.fuel_plan_decisions d where d.plan_id=f.id and d.actor_role='client' and d.decision='approve' and d.decided_at::date<=t.logged_on)
        and exists(select 1 from public.fuel_plan_decisions d where d.plan_id=f.id and d.actor_role='consultant' and d.decision='approve' and d.decided_at::date<=t.logged_on)
        and not exists(select 1 from public.fuel_plan_decisions d where d.plan_id=f.id and d.decision='decline' and d.decided_at::date<=t.logged_on)
      order by f.created_at desc limit 1
    ) approved on true
  ) adherence on true
  order by (coalesce(review.side_effect_reports,0)+coalesce(nutrition.symptom_checkins,0)>0) desc,
    (select count(*) from labs where labs.client_id=p.id) desc,
    greatest(review.latest_at,intake.latest,nutrition.latest_at) desc nulls last,p.id
$$;
revoke all on function public.core_portfolio() from public,anon,authenticated;
grant execute on function public.core_portfolio() to authenticated;

create function public.core_timeline(target uuid, since date, through date)
returns table (source_table text,source_ref text,event_on date,category text,label text,value numeric,unit text,details text)
language sql stable security invoker set search_path=''
as $$
  with events(source_table,source_ref,event_on,category,label,value,unit,details) as (
    select 'bio_observations',o.id::text,(o.observed_at at time zone 'UTC')::date,'BIO',o.biomarker_code,o.canonical_value,
      o.canonical_unit,case when o.reference_low is null and o.reference_high is null then 'Lab interval missing' else 'Lab interval recorded' end
      from public.bio_observations o where o.client_id=target
    union all select 'bio_monitoring',m.biomarker_code,m.baseline_on,'BIO baseline',m.biomarker_code,m.baseline,r.canonical_unit,'Client-entered baseline'
      from public.bio_monitoring m join public.bio_registry r on r.code=m.biomarker_code where m.client_id=target and m.baseline is not null
    union all select 'protocol_entries',p.id::text,p.created_at::date,'PROTOCOL',p.title,null,null,'Documentation date'
      from public.protocol_entries p where p.client_id=target
    union all select 'protocol_logs',p.id::text,p.recorded_at::date,'Adherence','Protocol adherence',null,null,
      p.adherence||case when nullif(btrim(p.side_effects),'') is not null then ' · Symptom report present' else '' end
      from public.protocol_logs p where p.client_id=target
    union all select 'vector_goals',g.id::text,g.created_at::date,'VECTOR',g.title,null,null,
      'Current status: '||g.status||coalesce(' · target '||g.target_date::text,'') from public.vector_goals g where g.client_id=target
    union all select 'body_measurements',m.id::text,m.measured_on,'Measurements','Weight',m.weight_kg,'kg',
      case when m.weight_kg is null then 'Weight missing' end from public.body_measurements m where m.client_id=target
    union all select 'wellness_entries',w.recorded_on::text,w.recorded_on,'Wellness','Sleep',w.sleep_hours,'hours',
      'Energy '||w.energy||'/5 · mood '||w.mood||'/5 · stress '||w.stress||'/5' from public.wellness_entries w where w.client_id=target
    union all select 'weekly_checkins',c.week_of::text,c.submitted_at::date,'Check-in','Weekly check-in',null,null,
      'Week starting '||c.week_of::text from public.weekly_checkins c where c.client_id=target
    union all select 'intake_assessments',i.id::text,i.submitted_at::date,'Assessment','Structured intake',null,null,i.version
      from public.intake_assessments i where i.client_id=target
    union all select 'optimization_assessments',a.id::text,a.submitted_at::date,'Assessment','Optimization profile',null,null,a.version
      from public.optimization_assessments a where a.client_id=target
    union all select 'fuel_entries',d.logged_on::text,d.logged_on,'FUEL','Logged energy',d.kcal,'kcal',
      case when c.complete_log then 'Marked complete · protein '||round(d.protein_g,1)||' g' else 'Completeness unconfirmed' end
      from generate_series(since,case when through-since between 0 and 180 and axiom_private.guide_allowed(target,'core')
        then through else since-1 end,interval '30 days') as chunks(day)
      cross join lateral public.fuel_daily_totals(target,chunks.day::date,least(through,chunks.day::date+29)) d
      left join public.fuel_checkins c on c.client_id=target and c.logged_on=d.logged_on
      where through-since between 0 and 180
    union all select 'core_case_items',c.id::text,c.created_at::date,'Consultant','Case '||c.kind,null,null,c.title
      from public.core_case_items c where c.client_id=target
  )
  select e.* from events e
  where through-since between 0 and 180 and (e.event_on between since and through or (e.category='BIO baseline' and e.event_on<since))
    and axiom_private.guide_allowed(target,'core')
  order by e.event_on desc,e.source_table,e.source_ref
$$;
revoke all on function public.core_timeline(uuid,date,date) from public,anon,authenticated;
grant execute on function public.core_timeline(uuid,date,date) to authenticated;

create function axiom_private.validate_core_source() returns trigger
language plpgsql security invoker set search_path=''
as $$
begin
  if new.source_table is not null and not exists (
    select 1 from public.core_timeline(new.client_id,current_date-180,current_date) t
    where t.source_table=new.source_table and t.source_ref=new.source_ref
  ) then
    raise exception 'Observation needs a current authorized source' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function axiom_private.validate_core_source() from public,anon,authenticated;
create trigger validate_core_source before insert on public.core_case_items
  for each row execute function axiom_private.validate_core_source();
