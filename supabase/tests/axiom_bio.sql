-- Run inside a transaction ending in rollback. Fixtures are synthetic.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e1200000-0000-4000-8000-000000000001','axiom-bio-fixture-client@example.test',now(),'{}'),
('e1200000-0000-4000-8000-000000000002','axiom-bio-fixture-staff@example.test',now(),'{}'),
('e1200000-0000-4000-8000-000000000003','axiom-bio-fixture-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e1200000-0000-4000-8000-000000000001','Synthetic BIO client','client'),
('e1200000-0000-4000-8000-000000000002','Synthetic BIO consultant','consultant'),
('e1200000-0000-4000-8000-000000000003','Synthetic BIO unrelated','client');
insert into public.client_assignments(client_id,consultant_id) values
('e1200000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000002');
insert into public.sharing_consents(client_id,granted,version) values
('e1200000-0000-4000-8000-000000000001',true,'development-v1');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.client_intelligence_consents(client_id,granted) values(auth.uid(),true);
insert into public.bio_reports(client_id,file_name,media_type,file_bytes,sha256,laboratory)
values(auth.uid(),'synthetic.csv','text/csv',250,repeat('e',64),'Synthetic Laboratory');
select set_config('axiom.bio_fixture_report',(select id::text from public.bio_reports where client_id=auth.uid()),true);
insert into storage.objects(bucket_id,name)
values('bio-reports-private',auth.uid()::text||'/'||current_setting('axiom.bio_fixture_report'));

insert into public.bio_observations(client_id,raw_name,raw_value,raw_unit,observed_at,reference_low,reference_high,source,report_id)
values(auth.uid(),'FASTING GLUCOSE',5,'mmol/L','2026-01-15',3,6,'csv',current_setting('axiom.bio_fixture_report')::uuid);
insert into public.bio_monitoring(client_id,biomarker_code,tracked,baseline,baseline_on) values(auth.uid(),'glucose',true,90,'2026-01-15');
do $$
begin
  if (select count(distinct domain) from public.bio_registry) <> 12 then raise exception 'Registry domain count'; end if;
  if not exists (select from public.bio_observations where client_id=auth.uid() and biomarker_code='glucose'
    and canonical_value=90.091 and canonical_unit='mg/dL' and raw_value=5 and laboratory='Synthetic Laboratory') then
    raise exception 'Normalization or preservation failed';
  end if;
  begin
    insert into public.bio_observations(client_id,raw_name,raw_value,raw_unit,observed_at,source)
    values(auth.uid(),'glucose',90.091,'mg/dL','2026-01-15','manual');
    raise exception 'Normalized duplicate accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.bio_observations(client_id,raw_name,raw_value,raw_unit,observed_at,source)
    values(auth.uid(),'glucose',1,'oz','2026-01-15','manual');
    raise exception 'Invalid unit accepted';
  exception when check_violation then null; end;
  begin
    insert into public.bio_observations(client_id,raw_name,raw_value,raw_unit,observed_at,source)
    values(auth.uid(),'glucose',1,'mg/dL','2026-01-15','csv');
    raise exception 'CSV accepted without original';
  exception when check_violation then null; end;
  begin
    insert into public.bio_guidance(client_id,biomarker_code,kind,low,source_note)
    values(auth.uid(),'glucose','professional_target',1,'Synthetic');
    raise exception 'A client was able to add professional guidance';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if exists (select from public.bio_reports where id=current_setting('axiom.bio_fixture_report')::uuid) then
    raise exception 'Prior consents exposed BIO report';
  end if;
  if exists (select from public.bio_review_queue() where report_id=current_setting('axiom.bio_fixture_report')::uuid) then
    raise exception 'Prior consents exposed BIO queue';
  end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.bio_consents(client_id,granted) values(auth.uid(),true);

select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if not exists (select from public.bio_review_queue() where report_id=current_setting('axiom.bio_fixture_report')::uuid and confirmed_count=1) then
    raise exception 'Confirmed shared report missing from review queue';
  end if;
  if not exists (select from storage.objects where bucket_id='bio-reports-private' and name like '%'||current_setting('axiom.bio_fixture_report')) then
    raise exception 'Assigned consultant cannot see explicitly shared original';
  end if;
end $$;
insert into public.bio_guidance(client_id,biomarker_code,kind,low,source_note)
values('e1200000-0000-4000-8000-000000000001','glucose','clinical_threshold',1,'Synthetic threshold provenance');
insert into public.bio_report_reviews(report_id,reviewed_through)
select report_id,last_confirmed_at from public.bio_review_queue() where report_id=current_setting('axiom.bio_fixture_report')::uuid;
do $$
begin
  if exists (select from public.bio_review_queue() where report_id=current_setting('axiom.bio_fixture_report')::uuid) then
    raise exception 'Reviewed reports still queued';
  end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$
begin
  if exists (select from public.bio_observations where report_id=current_setting('axiom.bio_fixture_report')::uuid) then
    raise exception 'Consultant without MFA can read';
  end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$
begin
  if exists (select from storage.objects where bucket_id='bio-reports-private' and name like '%'||current_setting('axiom.bio_fixture_report')) then
    raise exception 'Another client can see the report';
  end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.bio_consents set granted=false where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e1200000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if exists (select from public.bio_observations where report_id=current_setting('axiom.bio_fixture_report')::uuid)
    or exists (select from storage.objects where bucket_id='bio-reports-private' and name like '%'||current_setting('axiom.bio_fixture_report')) then
    raise exception 'Revocation did not immediately hide BIO results and files';
  end if;
end $$;
reset role;
select 'AXIOM BIO normalization, provenance, review and authorization assertions passed' as result;
