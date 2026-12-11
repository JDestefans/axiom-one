create table axiom_private.client_membership_classes (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  classification text not null check (classification in ('sandbox','private_beta','complimentary','commercial')),
  changed_at timestamptz not null default now()
);
create table axiom_private.invitation_membership_classes (
  request_id uuid primary key references public.enrollment_requests(id) on delete cascade,
  classification text not null check (classification in ('sandbox','private_beta','complimentary','commercial'))
);
create table axiom_private.membership_classification_audit (
  id bigint generated always as identity primary key,
  client_id uuid,
  request_id uuid,
  actor_id uuid,
  previous_class text not null,
  new_class text not null,
  changed_at timestamptz not null default now(),
  check (num_nonnulls(client_id,request_id)=1)
);
create table axiom_private.beta_adult_attestations (
  client_id uuid primary key references auth.users(id) on delete cascade,
  affirmed_at timestamptz not null default now()
);
create table axiom_private.beta_release_gate (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  approval_reference text check(length(btrim(approval_reference)) between 1 and 200),
  check (not enabled or approval_reference is not null)
);
insert into axiom_private.beta_release_gate(enabled) values(false);

create table axiom_private.beta_feature_flags (
  feature text primary key check (feature ~ '^[a-z][a-z0-9_]{1,49}$'),
  audience text not null check (audience in ('internal','private_beta','selected','general')),
  enabled boolean not null default false
);
create table axiom_private.beta_feature_participants (
  feature text references axiom_private.beta_feature_flags(feature) on delete cascade,
  client_id uuid references public.profiles(id) on delete cascade,
  primary key(feature,client_id)
);
create table axiom_private.beta_feature_usage (
  feature text references axiom_private.beta_feature_flags(feature) on delete cascade,
  client_id uuid references public.profiles(id) on delete cascade,
  used_on date not null default current_date,
  primary key(feature,client_id,used_on)
);
insert into axiom_private.beta_feature_flags(feature,audience,enabled) values('beta_feedback','private_beta',false);

create table axiom_private.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('bug','request','general','usability','workflow')),
  detail text not null check (length(btrim(detail)) between 1 and 1500),
  rating smallint check (rating between 1 and 5),
  app_version text not null check (app_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$' and length(app_version)<=20),
  platform text not null check (platform in ('web','ios','android')),
  screenshot bytea check (octet_length(screenshot) between 33 and 512000 and
    substring(screenshot for 8)=decode('89504e470d0a1a0a','hex') and
    substring(screenshot from 13 for 4)=decode('49484452','hex') and
    substring(screenshot from 17 for 4) between decode('00000001','hex') and decode('00000500','hex') and
    substring(screenshot from 21 for 4) between decode('00000001','hex') and decode('00000500','hex') and
    right(encode(screenshot,'hex'),24)='0000000049454e44ae426082'),
  screenshot_allowed boolean not null default false,
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  status text not null default 'new' check (status in ('new','reviewing','resolved')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewer_id uuid,
  check (screenshot is null or screenshot_allowed),
  check (category<>'usability' or rating is not null)
);
create index beta_feedback_client_recent on axiom_private.beta_feedback(client_id,submitted_at desc);

do $$
declare relation text;
begin
  foreach relation in array array['client_membership_classes','invitation_membership_classes','membership_classification_audit',
    'beta_adult_attestations','beta_release_gate','beta_feature_flags','beta_feature_participants','beta_feature_usage','beta_feedback'] loop
    execute format('alter table axiom_private.%I enable row level security',relation);
    execute format('revoke all on axiom_private.%I from public,anon,authenticated,service_role',relation);
  end loop;
end $$;

create function axiom_private.beta_admin() returns boolean language sql stable set search_path='' as $$
  select axiom_private.is_staff() and exists(select 1 from public.profiles where id=auth.uid() and role='admin' and active)
$$;

create function axiom_private.beta_pending_invite(target uuid) returns uuid language sql stable set search_path='' as $$
  select e.id from public.enrollment_requests e join auth.users u on u.id=e.invited_user_id
    where e.invited_user_id=target and e.status='sent' and e.archived_at is null and u.email_confirmed_at is not null
      and e.email=lower(u.email)
    order by e.created_at desc,e.id desc limit 1
$$;

alter table axiom_private.agreement_versions add column audience text not null default 'all'
  check (audience in ('all','private_beta','commercial'));
alter table axiom_private.agreement_versions add constraint beta_participation_is_scoped
  check ((kind<>'private_beta_participation' or audience='private_beta')
    and (kind<>'commercial_membership_terms' or audience='commercial'));

create function axiom_private.membership_classification(target uuid) returns text language sql stable set search_path='' as $$
  select coalesce(
    (select classification from axiom_private.client_membership_classes where client_id=target),
    (select classification from axiom_private.invitation_membership_classes where request_id=axiom_private.beta_pending_invite(target)),
    'sandbox')
$$;

create function axiom_private.agreement_current_for(target uuid)
returns setof axiom_private.agreement_versions language sql stable set search_path='' as $$
  select distinct on (kind) * from axiom_private.agreement_versions
  where effective_at<=statement_timestamp()
    and (audience='all' or audience=axiom_private.membership_classification(target))
  order by kind,revision desc
$$;

-- Reserved for a future approved payment integration. No billing path calls this function.
create function axiom_private.commercial_billing_eligible(target uuid) returns boolean
language sql stable set search_path='' as $$
  select axiom_private.membership_classification(target)='commercial'
    and exists(select 1 from public.profiles p where p.id=target and p.role='client' and p.active)
    and exists(select 1 from axiom_private.agreement_current_for(target) v
      join axiom_private.agreement_acceptances a on a.agreement_id=v.id and a.client_id=target
      where v.kind='commercial_membership_terms' and v.audience='commercial' and v.mandatory)
$$;

create or replace function axiom_private.agreement_catalog()
returns table(id uuid, kind text, revision integer, title text, summary text, content text,
  mandatory boolean, effective_at timestamptz, document_sha256 text, accepted_at timestamptz, is_current boolean)
language sql stable security definer set search_path='' as $$
  select v.id,v.kind,v.revision,v.title,v.summary,v.content,v.mandatory,v.effective_at,
    v.document_sha256,a.accepted_at,c.id is not null
  from axiom_private.agreement_versions v
  left join axiom_private.agreement_current_for(auth.uid()) c on c.id=v.id
  left join axiom_private.agreement_acceptances a on a.agreement_id=v.id and a.client_id=auth.uid()
  where axiom_private.agreement_subject(auth.uid()) and (a.accepted_at is not null or c.id is not null)
  order by v.kind,v.revision desc
$$;
create or replace function axiom_private.accept_client_agreement(agreement uuid, expected_hash text, affirmed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare client uuid := auth.uid();
begin
  if affirmed is distinct from true or not axiom_private.agreement_subject(client) then
    raise exception 'Agreement acceptance unavailable' using errcode='42501';
  end if;
  if not exists(select 1 from axiom_private.agreement_current_for(client) v
                where v.id=agreement and v.document_sha256=expected_hash) then
    raise exception 'Agreement changed or is unavailable' using errcode='22023';
  end if;
  insert into axiom_private.agreement_acceptances(client_id,agreement_id)
  values(client,agreement) on conflict do nothing;
end $$;

create or replace function axiom_private.require_client_agreements() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.role='client' and new.active and exists (
    select 1 from axiom_private.agreement_current_for(new.id) v
    where v.mandatory and not exists (
      select 1 from axiom_private.agreement_acceptances a where a.agreement_id=v.id and a.client_id=new.id
    )
  ) then
    raise exception 'Accept the current required agreements before activation' using errcode='42501';
  end if;
  return new;
end $$;

create function axiom_private.beta_required_kinds() returns text[] language sql immutable set search_path='' as $$
  select array['coaching_agreement','nonmedical_disclaimer','informed_consent','limited_release',
    'privacy_policy','ai_limitations','biological_data_review','private_beta_participation']::text[]
$$;

create function axiom_private.beta_requirements_met(target uuid) returns boolean language sql stable set search_path='' as $$
  select coalesce((select enabled from axiom_private.beta_release_gate where singleton),false)
    and exists(select 1 from axiom_private.beta_adult_attestations where client_id=target)
    and not exists (
      select 1 from unnest(axiom_private.beta_required_kinds()) as requirement(kind)
      where not exists (
        select 1 from axiom_private.agreement_current_for(target) v
        join axiom_private.agreement_acceptances a on a.agreement_id=v.id and a.client_id=target
        where v.kind=requirement.kind and v.mandatory
      )
    )
$$;

-- Preserve existing ownership, assignment, MFA and consent checks. The beta gate adds a restriction.
create or replace function axiom_private.can_read_client(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select (axiom_private.membership_classification(target)<>'private_beta'
       or axiom_private.beta_requirements_met(target))
    and exists (
      select 1 from public.profiles p where p.id=auth.uid() and p.active and (
        (p.role='client' and p.id=target)
        or (p.role in ('admin','consultant') and coalesce(auth.jwt()->>'aal','')='aal2' and exists (
          select 1 from public.client_assignments a join public.sharing_consents c on c.client_id=a.client_id
          join public.profiles cp on cp.id=a.client_id
          where a.client_id=target and a.consultant_id=p.id and a.active and c.granted and cp.active and cp.role='client'
        ))
      )
    )
$$;

create function axiom_private.beta_entry_status() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('classification',axiom_private.membership_classification(auth.uid()),
    'adult_confirmed',exists(select 1 from axiom_private.beta_adult_attestations where client_id=auth.uid()),
    'release_enabled',coalesce((select enabled from axiom_private.beta_release_gate where singleton),false),
    'eligible',axiom_private.beta_requirements_met(auth.uid()))
$$;

create function axiom_private.beta_confirm_adult(affirmed boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if affirmed is distinct from true or not axiom_private.agreement_subject(auth.uid()) then
    raise exception 'Adult confirmation unavailable' using errcode='42501';
  end if;
  insert into axiom_private.beta_adult_attestations(client_id) values(auth.uid()) on conflict do nothing;
end $$;

create function axiom_private.assign_membership(target uuid, target_type text, classification_value text) returns void
language plpgsql security definer set search_path='' as $$
declare previous text;
begin
  if not axiom_private.beta_admin() then raise exception 'Administrator MFA required' using errcode='42501'; end if;
  if classification_value is null or classification_value not in ('sandbox','private_beta','complimentary','commercial') then
    raise exception 'Unknown account classification' using errcode='22023';
  end if;
  if target_type='invitation' then
    perform 1 from public.enrollment_requests where id=target and status='pending' and archived_at is null for update;
    if not found then raise exception 'Pending invitation unavailable' using errcode='22023'; end if;
    select classification into previous from axiom_private.invitation_membership_classes where request_id=target;
    if coalesce(previous,'sandbox')=classification_value then return; end if;
    insert into axiom_private.invitation_membership_classes(request_id,classification) values(target,classification_value)
    on conflict(request_id) do update set classification=excluded.classification;
    insert into axiom_private.membership_classification_audit(request_id,actor_id,previous_class,new_class)
      values(target,auth.uid(),coalesce(previous,'sandbox'),classification_value);
  elsif target_type='client' then
    perform 1 from public.profiles where id=target and role='client' for update;
    if not found then raise exception 'Client unavailable' using errcode='22023'; end if;
    select classification into previous from axiom_private.client_membership_classes where client_id=target;
    if coalesce(previous,'sandbox')=classification_value then return; end if;
    insert into axiom_private.client_membership_classes(client_id,classification) values(target,classification_value)
    on conflict(client_id) do update set classification=excluded.classification,changed_at=now();
    insert into axiom_private.membership_classification_audit(client_id,actor_id,previous_class,new_class)
      values(target,auth.uid(),coalesce(previous,'sandbox'),classification_value);
  else
    raise exception 'Unknown account type' using errcode='22023';
  end if;
end $$;

create function axiom_private.inherit_invitation_membership() returns trigger
language plpgsql security definer set search_path='' as $$
declare classification_value text;
begin
  if new.role<>'client' then return new; end if;
  select classification into classification_value from axiom_private.invitation_membership_classes
    where request_id=axiom_private.beta_pending_invite(new.id);
  if classification_value='private_beta' and not axiom_private.beta_requirements_met(new.id) then
    raise exception 'Private beta admission requirements are incomplete' using errcode='42501';
  end if;
  if classification_value is not null and classification_value<>'sandbox' then
    insert into axiom_private.client_membership_classes(client_id,classification) values(new.id,classification_value);
    insert into axiom_private.membership_classification_audit(client_id,actor_id,previous_class,new_class)
      values(new.id,auth.uid(),'sandbox',classification_value);
  end if;
  return new;
end $$;
create trigger inherit_invitation_membership after insert on public.profiles
  for each row execute function axiom_private.inherit_invitation_membership();

create function axiom_private.beta_feature_allowed(target uuid, requested text) returns boolean
language sql stable set search_path='' as $$
  select exists (
    select 1 from axiom_private.beta_feature_flags f
    join public.profiles p on p.id=target and p.role='client' and p.active
    left join axiom_private.client_membership_classes m on m.client_id=p.id
    where f.feature=requested and f.enabled
      and (m.classification is distinct from 'private_beta' or axiom_private.beta_requirements_met(target))
      and case f.audience
        when 'internal' then coalesce(m.classification,'sandbox')='sandbox'
        when 'private_beta' then m.classification='private_beta'
        when 'selected' then exists(select 1 from axiom_private.beta_feature_participants x where x.feature=requested and x.client_id=target)
        when 'general' then true else false end
  )
$$;

create function axiom_private.beta_feature_access(requested text, record_usage boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not axiom_private.beta_feature_allowed(auth.uid(),requested) then return false; end if;
  if record_usage then
    insert into axiom_private.beta_feature_usage(feature,client_id) values(requested,auth.uid()) on conflict do nothing;
  end if;
  return true;
end $$;

create function axiom_private.beta_configure_flag(requested text, audience_value text, enabled_value boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not axiom_private.beta_admin() then raise exception 'Administrator MFA required' using errcode='42501'; end if;
  insert into axiom_private.beta_feature_flags(feature,audience,enabled) values(requested,audience_value,enabled_value)
    on conflict(feature) do update set audience=excluded.audience,enabled=excluded.enabled;
end $$;
create function axiom_private.beta_assign_flag(requested text, target uuid, enabled_value boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not axiom_private.beta_admin() then raise exception 'Administrator MFA required' using errcode='42501'; end if;
  if enabled_value then
    insert into axiom_private.beta_feature_participants(feature,client_id) values(requested,target) on conflict do nothing;
  elsif enabled_value is false then
    delete from axiom_private.beta_feature_participants where feature=requested and client_id=target;
  end if;
end $$;

create function axiom_private.beta_submit_feedback(category_value text, detail_value text, rating_value smallint,
    version_value text, platform_value text, screenshot_value text default null, screenshot_permission boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare report uuid;
begin
  if not axiom_private.beta_feature_allowed(auth.uid(),'beta_feedback') then
    raise exception 'Feedback is unavailable for this account' using errcode='42501';
  end if;
  if screenshot_value is not null and (screenshot_permission is distinct from true or length(screenshot_value)>682668) then
    raise exception 'Explicit permission and a supported screenshot are required' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,821));
  if (select count(*) from axiom_private.beta_feedback where client_id=auth.uid() and submitted_at>=now()-interval '1 day')>=10 then
    raise exception 'Feedback limit reached' using errcode='22023';
  end if;
  insert into axiom_private.beta_feedback(client_id,category,detail,rating,app_version,platform,screenshot,screenshot_allowed)
    values(auth.uid(),category_value,btrim(detail_value),rating_value,version_value,platform_value,
      decode(screenshot_value,'base64'),screenshot_permission)
    returning id into report;
  insert into axiom_private.beta_feature_usage(feature,client_id) values('beta_feedback',auth.uid()) on conflict do nothing;
  return report;
end $$;

create function axiom_private.beta_my_feedback() returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',id,'category',category,'status',status,'submitted_at',submitted_at,
    'has_screenshot',screenshot is not null)
  from axiom_private.beta_feedback where client_id=auth.uid()
  order by submitted_at desc,id desc limit 100
$$;
create function axiom_private.beta_withdraw_screenshot(report uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update axiom_private.beta_feedback set screenshot=null,screenshot_allowed=false
  where id=report and client_id=auth.uid();
  if not found then raise exception 'Feedback unavailable' using errcode='42501'; end if;
end $$;

create function axiom_private.beta_review_allowed(target uuid) returns boolean
language sql stable set search_path='' as $$
  select axiom_private.beta_admin() or (axiom_private.is_staff()
    and axiom_private.can_read_client(target)
    and exists(select 1 from public.client_assignments where client_id=target and consultant_id=auth.uid() and active))
$$;
create function axiom_private.beta_feedback_inbox() returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',f.id,'category',f.category,'detail',f.detail,'rating',f.rating,'app_version',f.app_version,
    'platform',f.platform,'has_screenshot',f.screenshot is not null,'priority',f.priority,'status',f.status,'submitted_at',f.submitted_at)
  from axiom_private.beta_feedback f where axiom_private.beta_review_allowed(f.client_id)
  order by f.submitted_at desc,f.id desc limit 100
$$;
create function axiom_private.beta_feedback_screenshot(report uuid) returns text
language sql stable security definer set search_path='' as $$
  select encode(f.screenshot,'base64') from axiom_private.beta_feedback f
  where f.id=report and f.screenshot_allowed and axiom_private.beta_review_allowed(f.client_id)
$$;
create function axiom_private.beta_review_feedback(report uuid, category_value text, priority_value text, status_value text)
returns void language plpgsql security definer set search_path='' as $$
begin
  update axiom_private.beta_feedback set category=category_value,priority=priority_value,status=status_value,
    reviewed_at=now(),reviewer_id=auth.uid()
  where id=report and axiom_private.beta_review_allowed(client_id);
  if not found then raise exception 'Feedback unavailable' using errcode='42501'; end if;
end $$;

create function axiom_private.beta_admin_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not axiom_private.beta_admin() then raise exception 'Administrator MFA required' using errcode='42501'; end if;
  return jsonb_build_object(
    'release_enabled',(select enabled from axiom_private.beta_release_gate where singleton),
    'invites',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at desc) from (
      select e.id,e.email,e.status,e.created_at,coalesce(m.classification,'sandbox') classification
      from public.enrollment_requests e left join axiom_private.invitation_membership_classes m on m.request_id=e.id
      where e.archived_at is null order by e.created_at desc limit 100
    ) i),'[]'::jsonb),
    'clients',coalesce((select jsonb_agg(to_jsonb(c) order by c.display_name) from (
      select p.id,p.display_name,p.active,coalesce(m.classification,'sandbox') classification,
        m.classification='private_beta' and axiom_private.beta_requirements_met(p.id) beta_eligible,
        coalesce(s.granted,false) sharing_enabled,
        coalesce(ci.granted,false) intelligence_sharing,
        coalesce(bio.granted,false) biological_sharing,
        coalesce(fuel.granted,false) nutrition_sharing,
        coalesce(guide.guide_enabled,false) guide_enabled,
        coalesce(guide.core_enabled,false) core_enabled,
        (select count(*) from axiom_private.agreement_current_for(p.id) v join axiom_private.agreement_acceptances a
          on a.agreement_id=v.id and a.client_id=p.id where v.kind=any(axiom_private.beta_required_kinds()) and v.mandatory) accepted_required,
        exists(select 1 from axiom_private.beta_adult_attestations a where a.client_id=p.id) adult_confirmed,
        (select count(distinct used_on) from axiom_private.beta_feature_usage u where u.client_id=p.id and u.used_on>=current_date-29) active_days,
        (select count(*) from public.core_case_items x where x.client_id=p.id and x.kind='task'
          and x.state in ('pending','deferred')) outstanding_actions
      from public.profiles p left join axiom_private.client_membership_classes m on m.client_id=p.id
        left join public.sharing_consents s on s.client_id=p.id
        left join public.client_intelligence_consents ci on ci.client_id=p.id
        left join public.bio_consents bio on bio.client_id=p.id
        left join public.fuel_consents fuel on fuel.client_id=p.id
        left join public.guide_consents guide on guide.client_id=p.id
      where p.role='client' order by p.display_name,p.id limit 100
    ) c),'[]'::jsonb),
    'flags',coalesce((select jsonb_agg(to_jsonb(f) order by f.feature) from axiom_private.beta_feature_flags f),'[]'::jsonb),
    'selected',coalesce((select jsonb_agg(to_jsonb(x)) from axiom_private.beta_feature_participants x),'[]'::jsonb),
    'usage',coalesce((select jsonb_object_agg(feature,total) from (
      select feature,count(*) total from axiom_private.beta_feature_usage where used_on>=current_date-29 group by feature
    ) u),'{}'::jsonb),
    'audit',coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (
      select * from axiom_private.membership_classification_audit order by id desc limit 100
    ) a),'[]'::jsonb));
end $$;

do $$
declare access_routine record;
begin
  for access_routine in select * from (values
    ('beta_entry_status','','jsonb'),('beta_confirm_adult','affirmed boolean','void'),
    ('assign_membership','target uuid, target_type text, classification_value text','void'),
    ('beta_feature_access','requested text, record_usage boolean','boolean'),
    ('beta_configure_flag','requested text, audience_value text, enabled_value boolean','void'),
    ('beta_assign_flag','requested text, target uuid, enabled_value boolean','void'),
    ('beta_submit_feedback','category_value text, detail_value text, rating_value smallint, version_value text, platform_value text, screenshot_value text default null, screenshot_permission boolean default false','uuid'),
    ('beta_my_feedback','','setof jsonb'),('beta_withdraw_screenshot','report uuid','void'),
    ('beta_feedback_inbox','','setof jsonb'),('beta_feedback_screenshot','report uuid','text'),
    ('beta_review_feedback','report uuid, category_value text, priority_value text, status_value text','void'),
    ('beta_admin_workspace','','jsonb')
  ) as requirements(name,definition,result)
  loop
    execute format('create function public.%I(%s) returns %s language sql security invoker set search_path='''' as %L',
      access_routine.name,access_routine.definition,access_routine.result,
      format('select %saxiom_private.%I(%s)',case when access_routine.result='setof jsonb' then '* from ' else '' end,
        access_routine.name,(select coalesce(string_agg(split_part(btrim(x),' ',1),','),'')
          from unnest(string_to_array(access_routine.definition,',')) x)));
    execute format('revoke all on function public.%I from public,anon,authenticated,service_role',access_routine.name);
    execute format('revoke all on function axiom_private.%I from public,anon,authenticated,service_role',access_routine.name);
    execute format('grant execute on function public.%I to authenticated',access_routine.name);
    execute format('grant execute on function axiom_private.%I to authenticated',access_routine.name);
  end loop;
end $$;
revoke all on function axiom_private.commercial_billing_eligible(uuid),axiom_private.agreement_current_for(uuid),axiom_private.membership_classification(uuid),axiom_private.beta_admin(),axiom_private.beta_pending_invite(uuid),
  axiom_private.beta_required_kinds(),axiom_private.beta_requirements_met(uuid),axiom_private.inherit_invitation_membership(),
  axiom_private.beta_feature_allowed(uuid,text),axiom_private.beta_review_allowed(uuid) from public,anon,authenticated,service_role;
