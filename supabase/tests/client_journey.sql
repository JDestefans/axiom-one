insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e4100000-0000-4000-8000-000000000001','journey-client@example.test',now(),'{}'),
('e4100000-0000-4000-8000-000000000002','journey-coach@example.test',now(),'{}'),
('e4100000-0000-4000-8000-000000000003','journey-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e4100000-0000-4000-8000-000000000001','Synthetic journey client','client'),
('e4100000-0000-4000-8000-000000000002','Synthetic journey coach','consultant'),
('e4100000-0000-4000-8000-000000000003','Synthetic journey outsider','client');
insert into public.client_assignments(client_id,consultant_id) values
('e4100000-0000-4000-8000-000000000001','e4100000-0000-4000-8000-000000000002');
insert into public.sharing_consents(client_id,granted,version) values
('e4100000-0000-4000-8000-000000000001',true,'development-v1');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e4100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.client_intelligence_consents(client_id,granted) values(auth.uid(),true);
insert into public.journey_intake_drafts(client_id,priorities) values(auth.uid(),'Synthetic draft');
insert into public.intake_assessments(client_id,priorities,routines,barriers)
values(auth.uid(),'Synthetic goals','Synthetic routines','Synthetic barriers');
select set_config('request.jwt.claims','{"sub":"e4100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    insert into public.journey_transitions(client_id,phase,rationale)
    values('e4100000-0000-4000-8000-000000000001','discover','Synthetic MFA denial');
    raise exception 'AAL1 coach changed the journey';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"e4100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
insert into public.journey_transitions(client_id,phase,rationale)
values('e4100000-0000-4000-8000-000000000001','establish','Intake reviewed');
insert into public.journey_assignments(client_id,title,purpose,criteria,due_on,destination,priority)
values('e4100000-0000-4000-8000-000000000001','Synthetic check-in','Review goal','Submit reflection',current_date,'weekly','focus');
do $$ begin
  if exists(select from public.journey_intake_drafts) then raise exception 'Coach read a private draft'; end if;
  begin
    insert into public.journey_transitions(client_id,phase,rationale)
    values('e4100000-0000-4000-8000-000000000001','execute','Synthetic invalid transition');
    raise exception 'Missing baseline and plan permitted launch';
  exception when check_violation then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"e4100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.journey_action_events(client_id,action_key,action_day,status)
select auth.uid(),id::text,due_on,'completed' from public.journey_assignments;
do $$ begin
  if not exists(select from public.journey_action_events where status='completed') then raise exception 'Client completion missing'; end if;
end $$;
update public.client_intelligence_consents set granted=false where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e4100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.journey_transitions) or exists(select from public.journey_action_events)
    or exists(select from public.journey_assignments) then raise exception 'Journey remained visible after revocation'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e4100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.journey_transitions) or exists(select from public.journey_intake_drafts)
    or exists(select from public.journey_action_events) then raise exception 'Journey leaked across clients'; end if;
end $$;
reset role;
select 'Journey privacy, coach MFA, guarded transition, assignment and client completion passed' as result;
