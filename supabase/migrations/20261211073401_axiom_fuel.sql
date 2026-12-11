create table public.fuel_consents (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  granted boolean not null,
  version text not null default 'fuel-v1' check(version='fuel-v1')
);
alter table public.fuel_consents enable row level security;
revoke all on public.fuel_consents from public,anon,authenticated;
grant select,insert(client_id,granted),update(granted) on public.fuel_consents to authenticated;
create policy fuel_consent_read on public.fuel_consents for select to authenticated using (axiom_private.can_read_intelligence(client_id));
create policy fuel_consent_add on public.fuel_consents for insert to authenticated
  with check (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id));
create policy fuel_consent_update on public.fuel_consents for update to authenticated
  using (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id))
  with check (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id));

create function axiom_private.can_read_fuel(target uuid) returns boolean
language sql stable security invoker set search_path=''
as $$
  select axiom_private.can_read_intelligence(target) and (
    target=(select auth.uid()) or exists (select 1 from public.fuel_consents c where c.client_id=target and c.granted)
  )
$$;
revoke all on function axiom_private.can_read_fuel(uuid) from public,anon,authenticated;
grant execute on function axiom_private.can_read_fuel(uuid) to authenticated;

create table public.fuel_settings (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  units text not null check(units in ('us','metric')),
  age integer not null check(age between 18 and 100),
  formula_input text not null check(formula_input in ('male_constant','female_constant')),
  weight_kg numeric(7,3) not null check(weight_kg between 35 and 400),
  height_cm numeric(6,2) not null check(height_cm between 120 and 230),
  goal_weight_kg numeric(7,3) check(goal_weight_kg between 35 and 400),
  body_fat_pct numeric(5,2) check(body_fat_pct between 4 and 70),
  body_fat_reliable boolean not null,
  activity text not null check(activity in ('low','light','moderate','high')),
  exercise_kcal numeric(6,2) not null check(exercise_kcal between 0 and 1000),
  goal text not null check(goal in ('fat_loss','maintenance','muscle','recomposition','endurance','wellness')),
  protein_basis text not null check(protein_basis in ('current','goal','lean')),
  review_hold boolean not null,
  check(not body_fat_reliable or body_fat_pct is not null),
  check(protein_basis <> 'goal' or goal_weight_kg is not null),
  check(protein_basis <> 'lean' or body_fat_reliable)
);

create table public.fuel_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  logged_on date not null check(logged_on between date '1900-01-01' and current_date+1),
  meal text not null check(meal in ('breakfast','lunch','dinner','snack','hydration')),
  label text not null check(length(btrim(label)) between 1 and 160),
  kcal numeric(8,2) not null default 0 check(kcal between 0 and 6000),
  protein_g numeric(7,2) not null default 0 check(protein_g between 0 and 400),
  carbs_g numeric(7,2) not null default 0 check(carbs_g between 0 and 900),
  fat_g numeric(7,2) not null default 0 check(fat_g between 0 and 400),
  fiber_g numeric(7,2) not null default 0 check(fiber_g between 0 and 150),
  water_ml numeric(8,2) not null default 0 check(water_ml between 0 and 10000),
  sodium_mg numeric(9,2) not null default 0 check(sodium_mg between 0 and 20000),
  potassium_mg numeric(9,2) not null default 0 check(potassium_mg between 0 and 20000),
  magnesium_mg numeric(9,2) not null default 0 check(magnesium_mg between 0 and 10000),
  created_at timestamptz not null default now(),
  check(kcal+protein_g+carbs_g+fat_g+fiber_g+water_ml+sodium_mg+potassium_mg+magnesium_mg > 0)
);
create index on public.fuel_entries(client_id,logged_on desc,created_at desc);

create table public.fuel_checkins (
  client_id uuid references public.profiles(id) on delete cascade,
  logged_on date not null check(logged_on between date '1900-01-01' and current_date+1),
  complete_log boolean not null,
  hunger integer not null check(hunger between 1 and 5),
  satiety integer not null check(satiety between 1 and 5),
  recovery integer not null check(recovery between 1 and 5),
  activity_minutes integer not null check(activity_minutes between 0 and 1440),
  performance_notes text check(length(performance_notes)<=1000),
  symptoms text check(length(symptoms)<=1000),
  notes text check(length(notes)<=1500),
  submitted_at timestamptz not null default now(),
  primary key(client_id,logged_on)
);

create table public.fuel_library (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check(length(btrim(name)) between 1 and 120),
  kind text not null check(kind in ('food','meal','plan')),
  items jsonb not null,
  created_at timestamptz not null default now(),
  unique(client_id,kind,name)
);
create index on public.fuel_library(client_id,created_at desc);

create function axiom_private.validate_fuel_library() returns trigger
language plpgsql security invoker set search_path=''
as $$
declare item jsonb; n integer; test public.fuel_entries;
begin
  if jsonb_typeof(new.items)<>'array' then raise exception 'Items must be a list' using errcode='23514'; end if;
  n := jsonb_array_length(new.items);
  if n not between 1 and 40 or (new.kind='food' and n<>1) then
    raise exception 'Invalid number of saved items' using errcode='23514';
  end if;
  for item in select value from jsonb_array_elements(new.items) loop
    if jsonb_typeof(item)<>'object' then raise exception 'Invalid saved item' using errcode='23514'; end if;
    test := jsonb_populate_record(null::public.fuel_entries,item);
    if test.label is null or length(btrim(test.label)) not between 1 and 160
      or test.meal is null or test.meal not in ('breakfast','lunch','dinner','snack','hydration')
      or coalesce(test.kcal,-1) not between 0 and 6000 or coalesce(test.protein_g,-1) not between 0 and 400
      or coalesce(test.carbs_g,-1) not between 0 and 900 or coalesce(test.fat_g,-1) not between 0 and 400
      or coalesce(test.fiber_g,-1) not between 0 and 150 or coalesce(test.water_ml,-1) not between 0 and 10000
      or coalesce(test.sodium_mg,-1) not between 0 and 20000 or coalesce(test.potassium_mg,-1) not between 0 and 20000
      or coalesce(test.magnesium_mg,-1) not between 0 and 10000
      or test.kcal+test.protein_g+test.carbs_g+test.fat_g+test.fiber_g+test.water_ml+test.sodium_mg+test.potassium_mg+test.magnesium_mg <= 0
      or item - array['meal','label','kcal','protein_g','carbs_g','fat_g','fiber_g','water_ml','sodium_mg','potassium_mg','magnesium_mg'] <> '{}'::jsonb then
      raise exception 'Invalid saved item values' using errcode='23514';
    end if;
  end loop;
  return new;
end $$;
revoke all on function axiom_private.validate_fuel_library() from public,anon,authenticated;
create trigger validate_fuel_library before insert on public.fuel_library
  for each row execute function axiom_private.validate_fuel_library();

create table public.fuel_plans (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  proposed_by uuid not null default auth.uid() references public.profiles(id),
  goal text not null check(goal in ('fat_loss','maintenance','muscle','recomposition','endurance','wellness')),
  kcal integer not null check(kcal between 1500 and 5000),
  protein_g integer not null check(protein_g between 40 and 300),
  carbs_g integer not null check(carbs_g between 100 and 800),
  fat_g integer not null check(fat_g between 35 and 220),
  fiber_g integer not null check(fiber_g between 15 and 70),
  water_ml integer not null check(water_ml between 1500 and 4500),
  protein_basis text not null check(protein_basis in ('current','goal','lean','consultant_override')),
  rationale text not null check(length(btrim(rationale)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check(abs(kcal-(4*protein_g+4*carbs_g+9*fat_g))<=50),
  check(kcal*0.2 <= 9*fat_g and 9*fat_g <= kcal*0.4)
);
create index on public.fuel_plans(client_id,created_at desc);

create table public.fuel_plan_decisions (
  plan_id uuid references public.fuel_plans(id),
  actor_id uuid not null default auth.uid() references public.profiles(id),
  actor_role text not null check(actor_role in ('client','consultant')),
  decision text not null check(decision in ('approve','decline')),
  feedback text check(length(feedback)<=1500),
  decided_at timestamptz not null default now(),
  primary key(plan_id,actor_id)
);

do $$
declare relation text;
begin
  foreach relation in array array['fuel_settings','fuel_entries','fuel_checkins','fuel_library','fuel_plans','fuel_plan_decisions'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public,anon,authenticated',relation);
    execute format('grant select on public.%I to authenticated',relation);
  end loop;
  foreach relation in array array['fuel_settings','fuel_entries','fuel_checkins','fuel_library','fuel_plans'] loop
    execute format('create policy fuel_read on public.%I for select to authenticated using (axiom_private.can_read_fuel(client_id))',relation);
  end loop;
  foreach relation in array array['fuel_settings','fuel_entries','fuel_checkins','fuel_library'] loop
    execute format('create policy fuel_client_add on public.%I for insert to authenticated with check (client_id=(select auth.uid()) and axiom_private.can_read_fuel(client_id))',relation);
  end loop;
  execute 'create policy fuel_settings_edit on public.fuel_settings for update to authenticated using (client_id=(select auth.uid()) and axiom_private.can_read_fuel(client_id)) with check (client_id=(select auth.uid()) and axiom_private.can_read_fuel(client_id))';
  execute 'create policy fuel_entry_remove on public.fuel_entries for delete to authenticated using (client_id=(select auth.uid()) and axiom_private.can_read_fuel(client_id))';
end $$;

grant insert(client_id,units,age,formula_input,weight_kg,height_cm,goal_weight_kg,body_fat_pct,body_fat_reliable,activity,exercise_kcal,goal,protein_basis,review_hold),
  update(units,age,formula_input,weight_kg,height_cm,goal_weight_kg,body_fat_pct,body_fat_reliable,activity,exercise_kcal,goal,protein_basis,review_hold)
  on public.fuel_settings to authenticated;
grant insert(client_id,logged_on,meal,label,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,sodium_mg,potassium_mg,magnesium_mg),delete
  on public.fuel_entries to authenticated;
grant insert(client_id,logged_on,complete_log,hunger,satiety,recovery,activity_minutes,performance_notes,symptoms,notes)
  on public.fuel_checkins to authenticated;
grant insert(client_id,name,kind,items) on public.fuel_library to authenticated;
grant insert(client_id,goal,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,protein_basis,rationale) on public.fuel_plans to authenticated;
grant insert(plan_id,actor_role,decision,feedback) on public.fuel_plan_decisions to authenticated;

create policy fuel_plan_propose on public.fuel_plans for insert to authenticated with check (
  proposed_by=(select auth.uid()) and axiom_private.can_read_fuel(client_id)
  and (protein_basis<>'consultant_override' or axiom_private.is_staff())
  and exists(select 1 from public.fuel_settings s where s.client_id=fuel_plans.client_id and not s.review_hold
        and s.weight_kg/power(s.height_cm/100,2)>=18.5
        and (s.goal_weight_kg is null or s.goal_weight_kg/power(s.height_cm/100,2)>=18.5))
);
create policy fuel_decision_read on public.fuel_plan_decisions for select to authenticated using (
  exists(select 1 from public.fuel_plans p where p.id=plan_id and axiom_private.can_read_fuel(p.client_id))
);
create policy fuel_decision_add on public.fuel_plan_decisions for insert to authenticated with check (
  actor_id=(select auth.uid()) and exists (
    select 1 from public.fuel_plans p where p.id=plan_id and axiom_private.can_read_fuel(p.client_id)
      and ((actor_role='client' and p.client_id=(select auth.uid())) or
           (actor_role='consultant' and p.client_id<>(select auth.uid()) and axiom_private.is_staff()))
      and (decision='decline' or exists(select 1 from public.fuel_settings s where s.client_id=p.client_id and not s.review_hold
        and s.weight_kg/power(s.height_cm/100,2)>=18.5
        and (s.goal_weight_kg is null or s.goal_weight_kg/power(s.height_cm/100,2)>=18.5)))
  )
);

create function public.fuel_review_queue()
returns table(client_id uuid,display_name text,pending_plans bigint,symptom_checkins bigint,latest_at timestamptz)
language sql stable security invoker set search_path=''
as $$
  with events as (
    select p.client_id,p.created_at as event_at,'plan' as kind from public.fuel_plans p
    where not exists(select 1 from public.fuel_plan_decisions d where d.plan_id=p.id and
      (d.actor_id=(select auth.uid()) or d.decision='decline'))
    union all
    select c.client_id,c.submitted_at,'checkin' from public.fuel_checkins c
    where nullif(btrim(c.symptoms),'') is not null and c.logged_on>=current_date-6
  )
  select e.client_id,p.display_name,count(*) filter(where e.kind='plan'),count(*) filter(where e.kind='checkin'),max(e.event_at)
  from events e join public.profiles p on p.id=e.client_id
  where axiom_private.is_staff()
  group by e.client_id,p.display_name
  order by count(*) filter(where e.kind='checkin') desc,max(e.event_at) desc
$$;
revoke all on function public.fuel_review_queue() from public,anon,authenticated;
grant execute on function public.fuel_review_queue() to authenticated;

create function public.fuel_daily_totals(target uuid, since date, through date)
returns table(logged_on date,kcal numeric,protein_g numeric,carbs_g numeric,fat_g numeric,fiber_g numeric,
  water_ml numeric,sodium_mg numeric,potassium_mg numeric,magnesium_mg numeric)
language sql stable security invoker set search_path=''
as $$
  select e.logged_on,sum(e.kcal),sum(e.protein_g),sum(e.carbs_g),sum(e.fat_g),sum(e.fiber_g),
    sum(e.water_ml),sum(e.sodium_mg),sum(e.potassium_mg),sum(e.magnesium_mg)
  from public.fuel_entries e
  where e.client_id=target and e.logged_on between since and through and through-since between 0 and 30
  group by e.logged_on order by e.logged_on desc
$$;
create function public.fuel_context_allowed(target uuid) returns boolean
language sql stable security invoker set search_path=''
as $$ select axiom_private.can_read_fuel(target) $$;
revoke all on function public.fuel_daily_totals(uuid,date,date), public.fuel_context_allowed(uuid) from public,anon,authenticated;
grant execute on function public.fuel_daily_totals(uuid,date,date), public.fuel_context_allowed(uuid) to authenticated;
