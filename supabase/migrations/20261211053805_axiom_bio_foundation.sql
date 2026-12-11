create table public.bio_registry (
  code text primary key,
  name text not null,
  domain text not null,
  canonical_unit text not null,
  aliases text[] not null default '{}'
);

insert into public.bio_registry(code,name,domain,canonical_unit,aliases) values
('glucose','Glucose','Metabolic health','mg/dL',array['blood glucose','fasting glucose']),
('hba1c','Hemoglobin A1c','Metabolic health','%',array['a1c','hba1c']),
('tsh','Thyroid stimulating hormone','Hormonal and endocrine health','mIU/L',array['tsh','thyrotropin']),
('ldl_c','LDL cholesterol','Cardiovascular health','mg/dL',array['ldl','ldl-c']),
('hemoglobin','Hemoglobin','Hematology','g/dL',array['hgb','hb','haemoglobin']),
('crp','C-reactive protein','Inflammation','mg/L',array['crp']),
('alt','Alanine aminotransferase','Liver function','U/L',array['alt','sgpt']),
('creatinine','Creatinine','Kidney function','mg/dL',array['serum creatinine']),
('vitamin_d_25oh','25-hydroxyvitamin D','Nutritional status','ng/mL',array['25-oh vitamin d','25(oh)d','25 hydroxy vitamin d']),
('sodium','Sodium','Electrolytes','mmol/L',array['na']),
('resting_hr','Resting heart rate','Recovery and autonomic function','bpm',array['rhr']),
('body_fat','Body fat','Body composition','%',array['body fat percentage']),
('vo2_max','VO2 max','Physical performance','mL/kg/min',array['vo2max']);

create table public.bio_unit_conversions (
  biomarker_code text references public.bio_registry(code),
  input_unit text not null,
  factor numeric(18,8) not null check (factor > 0),
  primary key (biomarker_code,input_unit)
);
insert into public.bio_unit_conversions values
('glucose','mmol/l',18.0182),('ldl_c','mmol/l',38.67),('hemoglobin','g/l',0.1),
('creatinine','umol/l',0.011312),('vitamin_d_25oh','nmol/l',0.4),('crp','mg/dl',10),
('tsh','uiu/ml',1),('sodium','meq/l',1),('resting_hr','beats/min',1);

create table public.bio_consents (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  granted boolean not null,
  version text not null default 'bio-v1' check (version='bio-v1')
);

create table public.bio_reports (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id),
  file_name text not null check (length(file_name) between 1 and 255),
  media_type text not null check (media_type in ('application/pdf','image/jpeg','image/png','image/webp','text/csv')),
  file_bytes integer not null check (file_bytes between 1 and 10485760),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  laboratory text not null check (length(btrim(laboratory)) between 1 and 160),
  created_at timestamptz not null default now(),
  unique(client_id,sha256),
  unique(id,client_id)
);

create table public.bio_observations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id),
  biomarker_code text not null references public.bio_registry(code),
  canonical_unit text not null,
  canonical_value numeric(20,8) not null,
  raw_name text not null check (length(btrim(raw_name)) between 1 and 160),
  raw_value numeric(20,8) not null check (abs(raw_value) <= 1000000000),
  raw_unit text not null check (length(btrim(raw_unit)) between 1 and 40),
  observed_at timestamptz not null,
  laboratory text check (length(laboratory) <= 160),
  reference_low numeric(20,8) check (abs(reference_low) <= 1000000000),
  reference_high numeric(20,8) check (abs(reference_high) <= 1000000000),
  notes text check (length(notes) <= 1000),
  source text not null check (source in ('manual','csv','pdf_text','report_transcription')),
  report_id uuid,
  confirmed_at timestamptz not null default now(),
  foreign key(report_id,client_id) references public.bio_reports(id,client_id),
  constraint observation_reference_order check (reference_low is null or reference_high is null or reference_low <= reference_high),
  constraint observation_duplicate unique (client_id,biomarker_code,observed_at,canonical_value)
);
create index on public.bio_observations(client_id,biomarker_code,observed_at desc);
create index on public.bio_observations(report_id,client_id);

create table public.bio_monitoring (
  client_id uuid references public.profiles(id) on delete cascade,
  biomarker_code text references public.bio_registry(code),
  tracked boolean not null default true,
  baseline numeric(20,8) check (abs(baseline) <= 1000000000),
  baseline_on date,
  check ((baseline is null) = (baseline_on is null)),
  primary key(client_id,biomarker_code)
);

create table public.bio_guidance (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  biomarker_code text not null references public.bio_registry(code),
  author_id uuid not null default auth.uid() references public.profiles(id),
  kind text not null check (kind in ('professional_target','clinical_threshold')),
  low numeric(20,8) check (abs(low) <= 1000000000),
  high numeric(20,8) check (abs(high) <= 1000000000),
  check (num_nonnulls(low,high) > 0 and (low is null or high is null or low <= high)),
  source_note text not null check (length(btrim(source_note)) between 1 and 1000),
  recorded_at timestamptz not null default now()
);
create index on public.bio_guidance(client_id,biomarker_code,recorded_at desc);

create table public.bio_report_reviews (
  report_id uuid not null references public.bio_reports(id),
  consultant_id uuid not null default auth.uid() references public.profiles(id),
  reviewed_through timestamptz not null,
  primary key(report_id,consultant_id)
);

do $$
declare relation text;
begin
  foreach relation in array array['bio_registry','bio_unit_conversions','bio_consents','bio_reports',
    'bio_observations','bio_monitoring','bio_guidance','bio_report_reviews'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public,anon,authenticated',relation);
    execute format('grant select on public.%I to authenticated',relation);
  end loop;
end $$;
create policy registry_read on public.bio_registry for select to authenticated using (true);
create policy conversion_read on public.bio_unit_conversions for select to authenticated using (true);
create policy bio_consent_read on public.bio_consents for select to authenticated
  using (axiom_private.can_read_intelligence(client_id));
create policy bio_consent_add on public.bio_consents for insert to authenticated
  with check (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id));
create policy bio_consent_update on public.bio_consents for update to authenticated
  using (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id))
  with check (client_id=(select auth.uid()) and axiom_private.can_read_client(client_id));
grant insert(client_id,granted),update(granted) on public.bio_consents to authenticated;

create function axiom_private.can_read_bio(target uuid) returns boolean
language sql stable security invoker set search_path=''
as $$
  select axiom_private.can_read_intelligence(target) and (
    target=(select auth.uid()) or exists (
      select 1 from public.bio_consents c where c.client_id=target and c.granted
    )
  )
$$;
revoke all on function axiom_private.can_read_bio(uuid) from public,anon,authenticated;
grant execute on function axiom_private.can_read_bio(uuid) to authenticated;

do $$
declare relation text;
begin
  foreach relation in array array['bio_reports','bio_observations','bio_monitoring','bio_guidance'] loop
    execute format('create policy bio_read on public.%I for select to authenticated using (axiom_private.can_read_bio(client_id))',relation);
  end loop;
  foreach relation in array array['bio_reports','bio_observations'] loop
    execute format('create policy bio_add on public.%I for insert to authenticated with check (author_id=(select auth.uid()) and axiom_private.can_read_bio(client_id))',relation);
  end loop;
end $$;
grant insert(client_id,file_name,media_type,file_bytes,sha256,laboratory) on public.bio_reports to authenticated;
grant insert(client_id,raw_name,raw_value,raw_unit,observed_at,laboratory,reference_low,reference_high,notes,source,report_id)
  on public.bio_observations to authenticated;
create policy monitoring_add on public.bio_monitoring for insert to authenticated
  with check (client_id=(select auth.uid()) and axiom_private.can_read_bio(client_id));
create policy monitoring_edit on public.bio_monitoring for update to authenticated
  using (client_id=(select auth.uid()) and axiom_private.can_read_bio(client_id))
  with check (client_id=(select auth.uid()) and axiom_private.can_read_bio(client_id));
grant insert(client_id,biomarker_code,tracked,baseline,baseline_on),
  update(tracked,baseline,baseline_on) on public.bio_monitoring to authenticated;
create policy guidance_add on public.bio_guidance for insert to authenticated
  with check (author_id=(select auth.uid()) and axiom_private.is_staff() and axiom_private.can_read_bio(client_id));
grant insert(client_id,biomarker_code,kind,low,high,source_note) on public.bio_guidance to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bio-reports-private','bio-reports-private',false,10485760,
  array['application/pdf','image/jpeg','image/png','image/webp','text/csv']);
create policy bio_original_read on storage.objects for select to authenticated using (
  bucket_id='bio-reports-private' and exists (
    select 1 from public.bio_reports r
    where r.client_id::text=(storage.foldername(objects.name))[1]
      and objects.name=r.client_id::text||'/'||r.id::text
      and axiom_private.can_read_bio(r.client_id)
  )
);
create policy bio_original_upload on storage.objects for insert to authenticated with check (
  bucket_id='bio-reports-private' and exists (
    select 1 from public.bio_reports r
    where r.client_id::text=(storage.foldername(objects.name))[1]
      and objects.name=r.client_id::text||'/'||r.id::text and r.author_id=(select auth.uid())
      and axiom_private.can_read_bio(r.client_id)
  )
);

create function axiom_private.normalize_bio_observation() returns trigger
language plpgsql security invoker set search_path=''
as $$
declare
  marker record;
  report record;
  unit_key text;
  multiplier numeric;
begin
  if new.observed_at > statement_timestamp() + interval '1 day' then
    raise exception 'Observation time is in the future' using errcode='23514';
  end if;
  select r.* into marker from public.bio_registry r
    where lower(btrim(new.raw_name)) in (r.code,lower(r.name))
      or lower(btrim(new.raw_name))=any(r.aliases)
    order by (lower(btrim(new.raw_name))=r.code) desc limit 1;
  if not found then raise exception 'Unrecognized biomarker' using errcode='23514'; end if;
  unit_key := translate(lower(regexp_replace(new.raw_unit,'[[:space:]]','','g')),'µμ','uu');
  if unit_key=lower(marker.canonical_unit) then
    multiplier := 1;
  else
    select factor into multiplier from public.bio_unit_conversions
      where biomarker_code=marker.code and input_unit=unit_key;
    if not found then raise exception 'Unsupported biomarker unit' using errcode='23514'; end if;
  end if;
  if new.source <> 'manual' and new.report_id is null then
    raise exception 'An original report is required' using errcode='23514';
  end if;
  if new.report_id is not null then
    select r.media_type,r.laboratory into report from public.bio_reports r
    where r.id=new.report_id and r.client_id=new.client_id and exists (
      select 1 from storage.objects o where o.bucket_id='bio-reports-private'
        and o.name=r.client_id::text||'/'||r.id::text
    );
    if not found then raise exception 'Original report unavailable' using errcode='23514'; end if;
    if (new.source='csv' and report.media_type<>'text/csv')
      or (new.source='pdf_text' and report.media_type<>'application/pdf') then
      raise exception 'Source and original file type do not match' using errcode='23514';
    end if;
    new.laboratory := report.laboratory;
  end if;
  if (new.reference_low is not null or new.reference_high is not null)
    and nullif(btrim(new.laboratory),'') is null then
    raise exception 'Laboratory required for a reference interval' using errcode='23514';
  end if;
  new.biomarker_code := marker.code;
  new.canonical_unit := marker.canonical_unit;
  new.canonical_value := round(new.raw_value * multiplier, 4);
  return new;
end $$;
revoke all on function axiom_private.normalize_bio_observation() from public,anon,authenticated;
create trigger normalize_bio_observation before insert on public.bio_observations
  for each row execute function axiom_private.normalize_bio_observation();

create policy report_review_read on public.bio_report_reviews for select to authenticated using (
  consultant_id=(select auth.uid()) and axiom_private.is_staff() and exists (
    select 1 from public.bio_reports r where r.id=report_id and axiom_private.can_read_bio(r.client_id)
  )
);
create policy report_review_add on public.bio_report_reviews for insert to authenticated with check (
  consultant_id=(select auth.uid()) and axiom_private.is_staff() and exists (
    select 1 from public.bio_reports r where r.id=report_id and axiom_private.can_read_bio(r.client_id)
      and exists (select 1 from public.bio_observations o where o.report_id=r.id and o.confirmed_at=reviewed_through)
  )
);
create policy report_review_update on public.bio_report_reviews for update to authenticated using (
  consultant_id=(select auth.uid()) and axiom_private.is_staff() and exists (
    select 1 from public.bio_reports r where r.id=report_id and axiom_private.can_read_bio(r.client_id)
  )
) with check (
  consultant_id=(select auth.uid()) and axiom_private.is_staff() and exists (
    select 1 from public.bio_reports r where r.id=report_id and axiom_private.can_read_bio(r.client_id)
      and exists (select 1 from public.bio_observations o where o.report_id=r.id and o.confirmed_at=reviewed_through)
  )
);
grant insert(report_id,reviewed_through),update(reviewed_through) on public.bio_report_reviews to authenticated;

create function public.bio_review_queue()
returns table (report_id uuid, client_id uuid, display_name text, laboratory text,
  last_confirmed_at timestamptz, confirmed_count bigint)
language sql stable security invoker set search_path=''
as $$
  select r.id,r.client_id,p.display_name,r.laboratory,max(o.confirmed_at),count(*)
  from public.bio_reports r join public.bio_observations o on o.report_id=r.id
  join public.profiles p on p.id=r.client_id
  left join public.bio_report_reviews review on review.report_id=r.id
  where axiom_private.is_staff() and (review.report_id is null or o.confirmed_at > review.reviewed_through)
  group by r.id,r.client_id,p.display_name,r.laboratory
  order by max(o.confirmed_at) desc,r.id
$$;
revoke all on function public.bio_review_queue() from public,anon,authenticated;
grant execute on function public.bio_review_queue() to authenticated;
