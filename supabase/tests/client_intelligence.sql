-- Run in a transaction against a database with the Sprint 03 migration. Synthetic fixtures only.
insert into auth.users (id,email,email_confirmed_at,raw_app_meta_data) values
('93b7bcab-69c2-4ea8-b148-31f78201d701','axiom-s03-client@example.test',now(),'{}'),
('93b7bcab-69c2-4ea8-b148-31f78201d702','axiom-s03-consultant@example.test',now(),'{}'),
('93b7bcab-69c2-4ea8-b148-31f78201d703','axiom-s03-other-staff@example.test',now(),'{}'),
('93b7bcab-69c2-4ea8-b148-31f78201d704','axiom-s03-other-client@example.test',now(),'{}');

insert into public.profiles (id,display_name,role) values
('93b7bcab-69c2-4ea8-b148-31f78201d701','Synthetic client','client'),
('93b7bcab-69c2-4ea8-b148-31f78201d702','Synthetic consultant','consultant'),
('93b7bcab-69c2-4ea8-b148-31f78201d703','Synthetic other staff','admin'),
('93b7bcab-69c2-4ea8-b148-31f78201d704','Synthetic other client','client');

insert into public.client_assignments (client_id,consultant_id)
values ('93b7bcab-69c2-4ea8-b148-31f78201d701','93b7bcab-69c2-4ea8-b148-31f78201d702');
insert into public.sharing_consents (client_id,granted,version)
values ('93b7bcab-69c2-4ea8-b148-31f78201d701',true,'development-v1');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d701","role":"authenticated","aal":"aal1"}',true);
insert into public.client_details (client_id,preferred_name,accessibility_needs)
values (auth.uid(),'Synthetic client','Large text');
insert into public.intake_assessments (client_id,priorities,routines,barriers)
values (auth.uid(),'Build routine','Walk in the afternoon','Schedule changes');
insert into public.optimization_assessments (client_id,ratings)
values (auth.uid(),array[1,2,3,4,5,5,4,3,2,1,3,3]);
insert into public.vector_goals (client_id,title,success_measure)
values (auth.uid(),'Take a break','Log a break on two workdays');
insert into public.body_measurements (client_id,measured_on,weight_kg) values (auth.uid(),current_date,70);
insert into public.wellness_entries (client_id,recorded_on,sleep_hours,energy,mood,stress)
values (auth.uid(),current_date,7,3,3,2);
insert into public.weekly_checkins (client_id,week_of,wins,challenges,next_step)
values (auth.uid(),date_trunc('week',now())::date,'Logged a break','Busy week','Try Tuesday');

do $$
begin
  if not exists (select from public.client_details where client_id = auth.uid()) then raise exception 'Client cannot read own record'; end if;
  begin
    insert into public.optimization_assessments (client_id,ratings) values (auth.uid(),array[1,2]);
    raise exception 'Wrong domain count accepted';
  exception when check_violation then null; end;
  begin
    insert into public.client_messages (client_id,consultant_id,body)
    values (auth.uid(),'93b7bcab-69c2-4ea8-b148-31f78201d702','Before consent');
    raise exception 'Message accepted before scoped consent';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d702","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if exists (select from public.client_details where preferred_name = 'Synthetic client') then raise exception 'Legacy consent exposed Sprint records'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d701","role":"authenticated","aal":"aal1"}',true);
insert into public.client_intelligence_consents(client_id,granted) values (auth.uid(),true);
insert into public.client_messages (client_id,consultant_id,body)
values (auth.uid(),'93b7bcab-69c2-4ea8-b148-31f78201d702','Synthetic client message');
insert into storage.objects (bucket_id,name)
values ('client-progress-private', auth.uid()::text || '/2026-12-09_93b7bcab-69c2-4ea8-b148-31f78201d799.jpg');
do $$
begin
  if not exists (select from storage.objects where bucket_id = 'client-progress-private') then raise exception 'Client cannot see own photo'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d702","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if not exists (select from public.client_details where preferred_name = 'Synthetic client') then raise exception 'Authorized consultant cannot read'; end if;
  if exists (select from storage.objects where bucket_id = 'client-progress-private') then raise exception 'Consultant can see private photo'; end if;
  if not exists (select from public.client_review_priorities() where client_id = '93b7bcab-69c2-4ea8-b148-31f78201d701' and checkins=1 and messages=1) then raise exception 'Consultant queue missing entries'; end if;
end $$;
update public.vector_goals set status='active' where title='Take a break';
insert into public.protocol_entries (client_id,title,documentation)
values ('93b7bcab-69c2-4ea8-b148-31f78201d701','Synthetic routine','Agreed routine for fixture');

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d701","role":"authenticated","aal":"aal1"}',true);
insert into public.protocol_logs (client_id,protocol_id,adherence,side_effects,outcome)
select auth.uid(),id,'partial','Synthetic report','Recorded a follow-up' from public.protocol_entries where title='Synthetic routine';

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d702","role":"authenticated","aal":"aal1"}',true);
do $$
begin
  if exists (select from public.client_details where preferred_name='Synthetic client') then raise exception 'AAL1 consultant can read'; end if;
  if exists (select from public.client_review_priorities() where client_id='93b7bcab-69c2-4ea8-b148-31f78201d701') then raise exception 'AAL1 consultant can see priorities'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d703","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if exists (select from public.client_messages where body='Synthetic client message') then raise exception 'Unassigned administrator can see the thread'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d704","role":"authenticated","aal":"aal1"}',true);
do $$
begin
  if exists (select from storage.objects where bucket_id='client-progress-private') then raise exception 'Another client can see private photos'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d702","role":"authenticated","aal":"aal2"}',true);
insert into public.consultant_reviews(client_id,reviewed_through)
select client_id,latest_at from public.client_review_priorities()
where client_id='93b7bcab-69c2-4ea8-b148-31f78201d701' and side_effect_reports=1;
do $$
begin
  if not exists (select from public.consultant_reviews where client_id='93b7bcab-69c2-4ea8-b148-31f78201d701') then raise exception 'Side-effect report did not enter queue'; end if;
  if exists (select from public.client_review_priorities() where client_id='93b7bcab-69c2-4ea8-b148-31f78201d701') then raise exception 'Reviewed items still displayed'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d701","role":"authenticated","aal":"aal1"}',true);
update public.client_intelligence_consents set granted=false where client_id=auth.uid();

select set_config('request.jwt.claims','{"sub":"93b7bcab-69c2-4ea8-b148-31f78201d702","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if exists (select from public.client_messages where body='Synthetic client message') then raise exception 'Consent revocation did not hide messages'; end if;
  if exists (select from public.client_details where preferred_name='Synthetic client') then raise exception 'Consent revocation did not hide profile'; end if;
end $$;
reset role;
select 'Sprint 03 database assertions passed' as result;
