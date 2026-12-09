-- v0.3.3 sharing was described as profile and shared goals. New data requires its own grant.
create table public.client_intelligence_consents (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  granted boolean not null,
  version text not null default 'client-intelligence-v1' check (version = 'client-intelligence-v1')
);

alter table public.client_intelligence_consents enable row level security;
revoke all on public.client_intelligence_consents from public, anon, authenticated;
grant select on public.client_intelligence_consents to authenticated;
grant insert (client_id, granted), update (granted) on public.client_intelligence_consents to authenticated;
create policy intelligence_consent_read on public.client_intelligence_consents for select to authenticated
  using (axiom_private.can_read_client(client_id));
create policy intelligence_consent_add on public.client_intelligence_consents for insert to authenticated
  with check (client_id = (select auth.uid()) and axiom_private.can_read_client(client_id));
create policy intelligence_consent_edit on public.client_intelligence_consents for update to authenticated
  using (client_id = (select auth.uid()) and axiom_private.can_read_client(client_id))
  with check (client_id = (select auth.uid()) and axiom_private.can_read_client(client_id));

create function axiom_private.can_read_intelligence(target uuid) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select axiom_private.can_read_client(target)
    and (target = (select auth.uid()) or exists (
      select 1 from public.client_intelligence_consents c where c.client_id = target and c.granted
    ))
$$;
revoke all on function axiom_private.can_read_intelligence(uuid) from public, anon, authenticated;
grant execute on function axiom_private.can_read_intelligence(uuid) to authenticated;

create table public.client_details (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_name text not null check (length(btrim(preferred_name)) between 1 and 100),
  pronouns text check (length(pronouns) <= 80),
  time_zone text check (length(time_zone) <= 100),
  communication_preference text check (length(communication_preference) <= 300),
  priorities text check (length(priorities) <= 2000),
  accessibility_needs text check (length(accessibility_needs) <= 1000),
  background text check (length(background) <= 2000)
);

create table public.intake_assessments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  version text not null default 'intake-v1' check (version = 'intake-v1'),
  priorities text not null check (length(btrim(priorities)) between 1 and 2000),
  routines text not null check (length(btrim(routines)) between 1 and 2000),
  barriers text not null check (length(btrim(barriers)) between 1 and 2000),
  support text check (length(support) <= 2000),
  submitted_at timestamptz not null default now()
);

create table public.optimization_assessments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  version text not null default 'optimization-v1' check (version = 'optimization-v1'),
  ratings smallint[] not null check (
    array_ndims(ratings) = 1 and cardinality(ratings) = 12 and array_lower(ratings, 1) = 1
    and array_position(ratings, null::smallint) is null and 1 <= all(ratings) and 5 >= all(ratings)
  ),
  submitted_at timestamptz not null default now()
);

create table public.vector_goals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 160),
  success_measure text not null check (length(btrim(success_measure)) between 1 and 1500),
  target_date date,
  status text not null default 'proposed' check (status in ('proposed','active','paused','completed')),
  created_at timestamptz not null default now()
);

create table public.protocol_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 160),
  documentation text not null check (length(btrim(documentation)) between 1 and 3000),
  created_at timestamptz not null default now(),
  unique (id, client_id)
);

create table public.protocol_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  protocol_id uuid not null,
  adherence text not null check (adherence in ('as planned','partial','missed','not applicable')),
  side_effects text check (length(side_effects) <= 1500),
  outcome text not null check (length(btrim(outcome)) between 1 and 1500),
  recorded_at timestamptz not null default now(),
  foreign key (protocol_id, client_id) references public.protocol_entries(id, client_id) on delete cascade
);

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  measured_on date not null,
  weight_kg numeric(6,2) check (weight_kg > 0 and weight_kg <= 1000),
  waist_cm numeric(6,2) check (waist_cm > 0 and waist_cm <= 1000),
  hips_cm numeric(6,2) check (hips_cm > 0 and hips_cm <= 1000),
  chest_cm numeric(6,2) check (chest_cm > 0 and chest_cm <= 1000),
  check (num_nonnulls(weight_kg, waist_cm, hips_cm, chest_cm) > 0),
  unique (client_id, measured_on)
);

create table public.wellness_entries (
  client_id uuid not null references public.profiles(id) on delete cascade,
  recorded_on date not null,
  sleep_hours numeric(4,2) not null check (sleep_hours between 0 and 24),
  energy smallint not null check (energy between 1 and 5),
  mood smallint not null check (mood between 1 and 5),
  stress smallint not null check (stress between 1 and 5),
  notes text check (length(notes) <= 1000),
  primary key (client_id, recorded_on)
);

create table public.weekly_checkins (
  client_id uuid not null references public.profiles(id) on delete cascade,
  week_of date not null check (extract(isodow from week_of) = 1),
  wins text not null check (length(btrim(wins)) between 1 and 1500),
  challenges text not null check (length(btrim(challenges)) between 1 and 1500),
  next_step text not null check (length(btrim(next_step)) between 1 and 1500),
  submitted_at timestamptz not null default now(),
  primary key (client_id, week_of)
);

create table public.client_messages (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  consultant_id uuid not null references public.profiles(id),
  sender_id uuid not null default auth.uid() references public.profiles(id),
  body text not null check (length(btrim(body)) between 1 and 2000),
  sent_at timestamptz not null default now(),
  check (sender_id in (client_id, consultant_id) and client_id <> consultant_id)
);

create table public.consultant_reviews (
  client_id uuid not null references public.profiles(id) on delete cascade,
  consultant_id uuid not null default auth.uid() references public.profiles(id),
  reviewed_through timestamptz not null,
  primary key (client_id, consultant_id)
);

create index on public.intake_assessments(client_id, submitted_at desc);
create index on public.optimization_assessments(client_id, submitted_at desc);
create index on public.vector_goals(client_id, created_at desc);
create index on public.protocol_entries(client_id, created_at desc);
create index on public.protocol_logs(client_id, recorded_at desc);
create index on public.protocol_logs(protocol_id, client_id);
create index on public.weekly_checkins(client_id, submitted_at desc);
create index on public.client_messages(client_id, consultant_id, sent_at desc);
create index on public.client_messages(consultant_id, sent_at desc);

-- Reuse the v0.3.3 access rules for active clients and MFA-verified assigned staff.
do $$
declare
  relation text;
begin
  foreach relation in array array[
    'client_details','intake_assessments','optimization_assessments','vector_goals',
    'protocol_entries','protocol_logs','body_measurements','wellness_entries',
    'weekly_checkins','client_messages','consultant_reviews'
  ] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated', relation);
    execute format('grant select on public.%I to authenticated', relation);
  end loop;
  foreach relation in array array[
    'client_details','intake_assessments','optimization_assessments','vector_goals',
    'protocol_entries','protocol_logs','body_measurements','wellness_entries','weekly_checkins'
  ] loop
    execute format('create policy intelligence_read on public.%I for select to authenticated using (axiom_private.can_read_intelligence(client_id))', relation);
  end loop;
  foreach relation in array array[
    'client_details','intake_assessments','optimization_assessments','protocol_logs',
    'body_measurements','wellness_entries','weekly_checkins'
  ] loop
    execute format('create policy client_add on public.%I for insert to authenticated with check (client_id = (select auth.uid()) and axiom_private.can_read_intelligence(client_id))', relation);
  end loop;
  foreach relation in array array['client_details','body_measurements','wellness_entries'] loop
    execute format('create policy client_edit on public.%I for update to authenticated using (client_id = (select auth.uid()) and axiom_private.can_read_intelligence(client_id)) with check (client_id = (select auth.uid()) and axiom_private.can_read_intelligence(client_id))', relation);
  end loop;
end $$;

grant insert (client_id, preferred_name, pronouns, time_zone, communication_preference, priorities, accessibility_needs, background),
  update (preferred_name, pronouns, time_zone, communication_preference, priorities, accessibility_needs, background)
  on public.client_details to authenticated;
grant insert (client_id, priorities, routines, barriers, support) on public.intake_assessments to authenticated;
grant insert (client_id, ratings) on public.optimization_assessments to authenticated;
grant insert (client_id, title, success_measure, target_date), update (title, success_measure, target_date, status)
  on public.vector_goals to authenticated;
grant insert (client_id, title, documentation) on public.protocol_entries to authenticated;
grant insert (client_id, protocol_id, adherence, side_effects, outcome) on public.protocol_logs to authenticated;
grant insert (client_id, measured_on, weight_kg, waist_cm, hips_cm, chest_cm), update (weight_kg, waist_cm, hips_cm, chest_cm)
  on public.body_measurements to authenticated;
grant insert (client_id, recorded_on, sleep_hours, energy, mood, stress, notes),
  update (sleep_hours, energy, mood, stress, notes) on public.wellness_entries to authenticated;
grant insert (client_id, week_of, wins, challenges, next_step) on public.weekly_checkins to authenticated;
grant insert (client_id, consultant_id, body) on public.client_messages to authenticated;
grant insert (client_id, reviewed_through), update (reviewed_through) on public.consultant_reviews to authenticated;

create policy vector_add on public.vector_goals for insert to authenticated with check (
  author_id = (select auth.uid()) and axiom_private.can_read_intelligence(client_id)
);
create policy vector_edit on public.vector_goals for update to authenticated
  using (axiom_private.can_read_intelligence(client_id)) with check (axiom_private.can_read_intelligence(client_id));

create policy protocol_document on public.protocol_entries for insert to authenticated with check (
  author_id = (select auth.uid()) and axiom_private.is_staff() and axiom_private.can_read_intelligence(client_id)
);

-- A client can read their own thread history. Staff only see their own threads while sharing is enabled.
create policy message_read on public.client_messages for select to authenticated using (
  axiom_private.can_read_intelligence(client_id) and (select auth.uid()) in (client_id, consultant_id)
);
create policy message_send on public.client_messages for insert to authenticated with check (
  sender_id = (select auth.uid()) and axiom_private.can_read_intelligence(client_id)
  and exists (
    select 1 from public.client_assignments a
    join public.sharing_consents c on c.client_id = a.client_id
    where a.client_id = client_messages.client_id and a.consultant_id = client_messages.consultant_id
      and a.active and c.granted
  )
  and exists (
    select 1 from public.client_intelligence_consents c where c.client_id = client_messages.client_id and c.granted
  )
  and (sender_id = client_id or (sender_id = consultant_id and axiom_private.is_staff()))
);

create policy review_read on public.consultant_reviews for select to authenticated using (
  consultant_id = (select auth.uid()) and axiom_private.is_staff() and axiom_private.can_read_intelligence(client_id)
);
create policy review_add on public.consultant_reviews for insert to authenticated with check (
  consultant_id = (select auth.uid()) and axiom_private.is_staff()
  and axiom_private.can_read_intelligence(client_id) and reviewed_through <= now()
);
create policy review_edit on public.consultant_reviews for update to authenticated
  using (consultant_id = (select auth.uid()) and axiom_private.is_staff() and axiom_private.can_read_intelligence(client_id))
  with check (consultant_id = (select auth.uid()) and axiom_private.is_staff()
    and axiom_private.can_read_intelligence(client_id) and reviewed_through <= now());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('client-progress-private', 'client-progress-private', false, 5242880, array['image/jpeg']);
create policy progress_photo_read on storage.objects for select to authenticated using (
  bucket_id = 'client-progress-private' and (storage.foldername(name))[1] = (select auth.uid())::text
  and axiom_private.can_read_intelligence((select auth.uid()))
);
create policy progress_photo_add on storage.objects for insert to authenticated with check (
  bucket_id = 'client-progress-private' and (storage.foldername(name))[1] = (select auth.uid())::text
  and axiom_private.can_read_intelligence((select auth.uid()))
);
create policy progress_photo_remove on storage.objects for delete to authenticated using (
  bucket_id = 'client-progress-private' and (storage.foldername(name))[1] = (select auth.uid())::text
  and axiom_private.can_read_intelligence((select auth.uid()))
);

create function public.client_review_priorities()
returns table (
  client_id uuid, display_name text, side_effect_reports bigint,
  checkins bigint, messages bigint, latest_at timestamptz
)
language sql stable security invoker set search_path = ''
as $$
  with events as (
    select l.client_id, l.recorded_at as event_at, 'side_effect' as kind
      from public.protocol_logs l where nullif(btrim(l.side_effects), '') is not null
    union all
    select w.client_id, w.submitted_at, 'checkin' from public.weekly_checkins w
    union all
    select m.client_id, m.sent_at, 'message'
      from public.client_messages m where m.consultant_id = (select auth.uid()) and m.sender_id = m.client_id
  )
  select p.id, p.display_name,
    count(*) filter (where e.kind = 'side_effect'),
    count(*) filter (where e.kind = 'checkin'),
    count(*) filter (where e.kind = 'message'),
    max(e.event_at)
  from events e
  join public.profiles p on p.id = e.client_id
  left join public.consultant_reviews r on r.client_id = p.id and r.consultant_id = (select auth.uid())
  where axiom_private.is_staff() and axiom_private.can_read_intelligence(p.id)
    and (r.reviewed_through is null or e.event_at > r.reviewed_through)
  group by p.id, p.display_name
  order by (count(*) filter (where e.kind = 'side_effect') > 0) desc, max(e.event_at) desc, p.id
$$;
revoke all on function public.client_review_priorities() from public, anon, authenticated;
grant execute on function public.client_review_priorities() to authenticated;
