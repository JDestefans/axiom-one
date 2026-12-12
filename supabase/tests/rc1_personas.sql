-- Three synthetic clients in one database and one shared coach. Run with rollback.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
select ('e3100000-0000-4000-8000-00000000000'||n)::uuid,'rc1-'||n||'@example.test',now(),'{}'
from generate_series(1,5) n;
insert into public.profiles(id,display_name,role) values
('e3100000-0000-4000-8000-000000000001','RC1 A · Body composition','client'),
('e3100000-0000-4000-8000-000000000002','RC1 B · Biological observations','client'),
('e3100000-0000-4000-8000-000000000003','RC1 C · Private records','client'),
('e3100000-0000-4000-8000-000000000004','RC1 assigned coach','consultant'),
('e3100000-0000-4000-8000-000000000005','RC1 unassigned coach','consultant');
insert into public.client_assignments(client_id,consultant_id)
select id,'e3100000-0000-4000-8000-000000000004' from public.profiles where id::text like 'e3100000%' and role='client';
insert into public.sharing_consents(client_id,granted,version)
select id,true,'development-v1' from public.profiles where id::text like 'e3100000%' and role='client';
insert into public.client_intelligence_consents(client_id,granted)
select id,true from public.profiles where id::text like 'e3100000%' and role='client';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e3100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.vector_goals(client_id,title,success_measure) values
(auth.uid(),'Body composition routine','Log weekly measurements'),
(auth.uid(),'Nutrition consistency','Log five meals each week');
insert into public.body_measurements(client_id,measured_on,weight_kg) values(auth.uid(),current_date,75);
insert into public.fuel_entries(client_id,logged_on,meal,label,kcal,protein_g,water_ml)
values(auth.uid(),current_date,'lunch','Synthetic lunch',500,35,300);
insert into public.fuel_consents(client_id,granted) values(auth.uid(),true);
insert into storage.objects(bucket_id,name) values('client-progress-private',auth.uid()::text||'/synthetic-a.jpg');
do $$ begin
  if (select count(*) from public.vector_goals where client_id=auth.uid())<>2
    or not exists(select from public.fuel_daily_totals(auth.uid(),current_date,current_date) where kcal=500 and water_ml=300)
    or not exists(select from storage.objects where bucket_id='client-progress-private')
  then raise exception 'Body composition workflow incomplete'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e3100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
insert into public.bio_reports(client_id,file_name,media_type,file_bytes,sha256,laboratory)
values(auth.uid(),'synthetic-b.pdf','application/pdf',123,repeat('1',64),'Synthetic RC1 Lab');
insert into storage.objects(bucket_id,name)
select 'bio-reports-private',auth.uid()::text||'/'||id from public.bio_reports where client_id=auth.uid();
insert into public.bio_observations(client_id,raw_name,raw_value,raw_unit,observed_at,source,report_id)
select auth.uid(),'glucose',5,'mmol/L',current_date-7,'pdf_text',id from public.bio_reports where client_id=auth.uid();
insert into public.bio_observations(client_id,raw_name,raw_value,raw_unit,observed_at,source)
values(auth.uid(),'glucose',92,'mg/dL',current_date,'manual');
insert into public.bio_consents(client_id,granted) values(auth.uid(),true);
insert into public.wellness_entries(client_id,recorded_on,sleep_hours,mood,energy,stress) values(auth.uid(),current_date,7,4,4,2);
insert into public.guide_consents(client_id,guide_enabled,core_enabled) values(auth.uid(),false,true);
do $$ begin
  if (select count(*) from public.bio_observations where client_id=auth.uid() and canonical_unit='mg/dL')<>2
    or exists(select from public.vector_goals)
    or exists(select from storage.objects where bucket_id='client-progress-private')
  then raise exception 'Biological history or cross-client isolation failed'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e3100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
insert into public.guide_consents(client_id,guide_enabled,core_enabled) values(auth.uid(),true,true);
insert into public.guide_conversations(client_id,title,mode) values(auth.uid(),'Synthetic private GUIDE conversation','chat');
update public.sharing_consents set granted=false where client_id=auth.uid();
do $$ begin
  if not exists(select from public.guide_conversations where client_id=auth.uid())
    or exists(select from public.bio_observations)
  then raise exception 'Private client ownership failed'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e3100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.bio_observations) or exists(select from public.vector_goals) then raise exception 'AAL1 coach could read client rows'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e3100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal2"}',true);
insert into public.protocol_entries(client_id,title,documentation)
values('e3100000-0000-4000-8000-000000000002','Synthetic activity routine','Recorded existing walking practice');
do $$ begin
  if (select count(*) from public.vector_goals)<>2 or (select count(*) from public.bio_observations)<>2
    or not exists(select from public.core_timeline('e3100000-0000-4000-8000-000000000002',current_date-30,current_date) where category='BIO')
    or exists(select from public.guide_conversations)
    or exists(select from storage.objects where bucket_id='client-progress-private')
    or exists(select from public.core_case_access('e3100000-0000-4000-8000-000000000003'))
  then raise exception 'Scoped coach or revocation failed'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e3100000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.bio_observations) or exists(select from public.vector_goals)
  then raise exception 'Unassigned coach received client records'; end if;
end $$;
reset role;
select 'RC1 synthetic Client A goals, measurement, nutrition and photo; Client B labs, wellness and intervention; Client C GUIDE privacy; coach MFA and assignment passed' as result;
