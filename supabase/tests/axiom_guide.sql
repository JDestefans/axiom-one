-- Synthetic cases. Always run in a transaction ending in rollback.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e1400000-0000-4000-8000-000000000001','axiom-guide-fixture-client@example.test',now(),'{}'),
('e1400000-0000-4000-8000-000000000002','axiom-guide-fixture-staff@example.test',now(),'{}'),
('e1400000-0000-4000-8000-000000000003','axiom-guide-fixture-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e1400000-0000-4000-8000-000000000001','Synthetic GUIDE client','client'),
('e1400000-0000-4000-8000-000000000002','Synthetic GUIDE consultant','consultant'),
('e1400000-0000-4000-8000-000000000003','Synthetic GUIDE unrelated','client');
insert into public.client_assignments(client_id,consultant_id) values
('e1400000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000002');
insert into public.sharing_consents(client_id,granted,version) values
('e1400000-0000-4000-8000-000000000001',true,'development-v1');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e1400000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.guide_authorized(auth.uid(),'guide') then raise exception 'GUIDE enabled before consent'; end if;
end $$;
insert into public.client_intelligence_consents(client_id,granted) values(auth.uid(),true);
insert into public.guide_consents(client_id,guide_enabled,core_enabled) values(auth.uid(),true,true);
insert into public.guide_conversations(client_id,title,mode) values(auth.uid(),'Synthetic private thread','chat');
select set_config('axiom.guide_thread',(select id::text from public.guide_conversations where client_id=auth.uid()),true);
select set_config('axiom.guide_usage',public.guide_reserve(auth.uid(),'guide','synthetic')::text,true);
insert into public.guide_turns(client_id,conversation_id,message,response,provider,model,prompt_version,usage_id)
values(auth.uid(),current_setting('axiom.guide_thread')::uuid,'Synthetic private text','{"topic":"habits"}',
  'synthetic','rules-v1','guide-v1',current_setting('axiom.guide_usage')::uuid);
insert into public.guide_proposals(client_id,conversation_id,kind,habit)
values(auth.uid(),current_setting('axiom.guide_thread')::uuid,'habit','journal');
select set_config('axiom.guide_proposal',(select id::text from public.guide_proposals where client_id=auth.uid()),true);
do $$ begin
  if exists(select from public.vector_goals where client_id=auth.uid()) then raise exception 'Proposal wrote a goal before approval'; end if;
  begin
    perform public.guide_reserve(auth.uid(),'guide','openai-compatible');
    raise exception 'Remote provider exceeded zero spending budget';
  exception when sqlstate 'P0003' then null; end;
  begin
    perform public.guide_reserve(auth.uid(),'guide','anthropic');
    raise exception 'Claude exceeded zero spending budget';
  exception when sqlstate 'P0003' then null; end;
  for i in 1..4 loop
    perform public.guide_reserve(auth.uid(),'guide','synthetic');
  end loop;
  begin
    perform public.guide_reserve(auth.uid(),'guide','synthetic');
    raise exception 'Hourly quota exceeded';
  exception when sqlstate 'P0003' then null; end;
end $$;
select public.guide_approve(current_setting('axiom.guide_proposal')::uuid);
select public.guide_approve(current_setting('axiom.guide_proposal')::uuid);
do $$ begin
  if (select count(*) from public.vector_goals where client_id=auth.uid())<>1 then raise exception 'Approval write was not idempotent'; end if;
  if (select count(*) from public.guide_action_audit where client_id=auth.uid() and action='approve_habit')<>1
    then raise exception 'Approval audit missing'; end if;
end $$;
insert into public.guide_shared_summaries(client_id,conversation_id,summary)
values(auth.uid(),current_setting('axiom.guide_thread')::uuid,'Synthetic summary explicitly shared');

select set_config('request.jwt.claims','{"sub":"e1400000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.guide_authorized('e1400000-0000-4000-8000-000000000001','core') or exists(select from public.guide_shared_summaries) then
    raise exception 'MFA bypass for CORE or summary'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1400000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if not public.guide_authorized('e1400000-0000-4000-8000-000000000001','core') then raise exception 'Allowed consultant CORE unavailable'; end if;
  if exists(select from public.guide_turns where conversation_id=current_setting('axiom.guide_thread')::uuid)
    or exists(select from public.guide_conversations where id=current_setting('axiom.guide_thread')::uuid) then raise exception 'Private chat leaked to CORE'; end if;
  if not exists(select from public.guide_shared_summaries where summary='Synthetic summary explicitly shared') then raise exception 'Explicit summary missing'; end if;
  begin
    perform public.guide_approve(current_setting('axiom.guide_proposal')::uuid);
    raise exception 'Consultant performed GUIDE write';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims','{"sub":"e1400000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.guide_shared_summaries where conversation_id=current_setting('axiom.guide_thread')::uuid)
    or exists(select from public.guide_turns where conversation_id=current_setting('axiom.guide_thread')::uuid)
    or public.guide_authorized('e1400000-0000-4000-8000-000000000001','guide') then raise exception 'Cross-client GUIDE read'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1400000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.guide_consents set core_enabled=false where client_id=auth.uid();
update public.guide_shared_summaries set shared=false where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e1400000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if public.guide_authorized('e1400000-0000-4000-8000-000000000001','core') or exists(select from public.guide_shared_summaries
      where conversation_id=current_setting('axiom.guide_thread')::uuid) then raise exception 'Consent or summary revocation did not block future reads'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1400000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.guide_consents set guide_enabled=false where client_id=auth.uid();
delete from public.guide_conversations where id=current_setting('axiom.guide_thread')::uuid;
do $$ begin
  if exists(select from public.guide_turns where conversation_id=current_setting('axiom.guide_thread')::uuid)
    or exists(select from public.guide_shared_summaries where conversation_id=current_setting('axiom.guide_thread')::uuid)
    or exists(select from public.guide_proposals where conversation_id=current_setting('axiom.guide_thread')::uuid) then raise exception 'Delete left conversation content'; end if;
  if (select count(*) from public.guide_action_audit where client_id=auth.uid())<>4 then raise exception 'Privacy and approval audit missing'; end if;
end $$;
reset role;
select 'GUIDE isolation, MFA, consent, zero-budget, quota, approval, audit, and deletion assertions passed' as result;
