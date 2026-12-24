insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e6100000-0000-4000-8000-000000000001','weekly-client@example.test',now(),'{}'),
('e6100000-0000-4000-8000-000000000002','weekly-coach@example.test',now(),'{}'),
('e6100000-0000-4000-8000-000000000003','weekly-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e6100000-0000-4000-8000-000000000001','Synthetic weekly client','client'),
('e6100000-0000-4000-8000-000000000002','Synthetic weekly coach','consultant'),
('e6100000-0000-4000-8000-000000000003','Unassigned coach','consultant');
insert into public.client_assignments(client_id,consultant_id) values
('e6100000-0000-4000-8000-000000000001','e6100000-0000-4000-8000-000000000002');
insert into public.sharing_consents(client_id,granted,version) values
('e6100000-0000-4000-8000-000000000001',true,'development-v1');
insert into public.client_intelligence_consents(client_id,granted) values
('e6100000-0000-4000-8000-000000000001',true);
insert into public.weekly_checkins(client_id,week_of,wins,challenges,next_step) values
('e6100000-0000-4000-8000-000000000001','2026-12-07','Walked twice','Busy schedule','Plan ahead');
insert into axiom_private.weekly_review_pilot_clients(client_id)
values('e6100000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e6100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    insert into public.weekly_coach_reviews(client_id,week_of,observation,proposed_action)
    values('e6100000-0000-4000-8000-000000000001','2026-12-07','Synthetic observation','Synthetic action');
    raise exception 'AAL1 coach could publish';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"e6100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
insert into public.weekly_coach_reviews(client_id,week_of,observation,proposed_action)
values('e6100000-0000-4000-8000-000000000001','2026-12-07','Walks logged on two days','Pick two walks to schedule');
do $$ begin
  begin
    insert into public.weekly_review_responses(review_id,decision)
    values((select id from public.weekly_coach_reviews),'accepted');
    raise exception 'Coach accepted own action on behalf of client';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"e6100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.weekly_coach_reviews) then raise exception 'Unassigned coach could read review'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e6100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.weekly_review_responses(review_id,decision)
values((select id from public.weekly_coach_reviews),'accepted');
do $$ begin
  if not exists(select from public.weekly_review_responses where decision='accepted') then raise exception 'Client response missing'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e6100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if not exists(select from public.weekly_review_responses where decision='accepted') then raise exception 'Assigned coach cannot read client response'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e6100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.client_intelligence_consents set granted=false where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e6100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.weekly_coach_reviews) or exists(select from public.weekly_review_responses) then raise exception 'Revoked access exposed review'; end if;
end $$;
reset role;
select 'Weekly review publishing, assigned coach MFA, client response and consent revocation passed' as result;
