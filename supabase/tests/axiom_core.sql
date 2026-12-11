-- Synthetic CORE fixtures. Run in a transaction ending in rollback.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e1500000-0000-4000-8000-000000000001','axiom-core-fixture-client@example.test',now(),'{}'),
('e1500000-0000-4000-8000-000000000002','axiom-core-fixture-staff@example.test',now(),'{}'),
('e1500000-0000-4000-8000-000000000003','axiom-core-fixture-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e1500000-0000-4000-8000-000000000001','Synthetic CORE client','client'),
('e1500000-0000-4000-8000-000000000002','Synthetic CORE consultant','consultant'),
('e1500000-0000-4000-8000-000000000003','Synthetic excluded client','client');
insert into public.client_assignments(client_id,consultant_id) values
('e1500000-0000-4000-8000-000000000001','e1500000-0000-4000-8000-000000000002'),
('e1500000-0000-4000-8000-000000000003','e1500000-0000-4000-8000-000000000002');
insert into public.sharing_consents(client_id,granted,version) values
('e1500000-0000-4000-8000-000000000001',true,'development-v1'),
('e1500000-0000-4000-8000-000000000003',true,'development-v1');
insert into public.client_intelligence_consents(client_id,granted) values
('e1500000-0000-4000-8000-000000000001',true),
('e1500000-0000-4000-8000-000000000003',true);

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e1500000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.guide_consents(client_id,guide_enabled,core_enabled) values(auth.uid(),true,true);
insert into public.guide_conversations(client_id,title,mode) values(auth.uid(),'Synthetic transcript kept private','chat');
insert into public.vector_goals(client_id,title,success_measure,target_date) values(auth.uid(),'Synthetic dated goal','Synthetic measure',current_date+1);
insert into public.wellness_entries(client_id,recorded_on,sleep_hours,energy,mood,stress)
values(auth.uid(),current_date,7,3,3,2);

select set_config('request.jwt.claims','{"sub":"e1500000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.core_staff_ready() or exists(select from public.core_portfolio())
    or exists(select from public.core_timeline('e1500000-0000-4000-8000-000000000001',current_date-10,current_date))
    then raise exception 'CORE exposed data before AAL2'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1500000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$
begin
  if not public.core_staff_ready() then raise exception 'Staff MFA gate failed'; end if;
  if (select count(*) from public.core_portfolio() where client_id::text like 'e1500000%')<>1
    then raise exception 'Portfolio did not enforce separate CORE consent'; end if;
  if not exists(select from public.core_portfolio() where display_name='Synthetic CORE client' and goal_milestones=1)
    then raise exception 'Portfolio milestone aggregate missing'; end if;
  if (select count(*) from public.core_timeline('e1500000-0000-4000-8000-000000000001',current_date-10,current_date))<>2
    then raise exception 'CORE timeline isolation or aggregation failed'; end if;
  if exists(select from public.guide_conversations where title='Synthetic transcript kept private')
    then raise exception 'CORE can read private GUIDE conversation'; end if;
  begin
    insert into public.core_case_items(client_id,kind,origin,title,body,source_table,source_ref)
    values('e1500000-0000-4000-8000-000000000001','observation','core','Fabricated','Fabricated','vector_goals','synthetic-fabrication');
    raise exception 'Fabricated source accepted';
  exception when check_violation then null; end;
end $$;

insert into public.core_case_items(client_id,kind,origin,title,body,source_table,source_ref)
select 'e1500000-0000-4000-8000-000000000001','observation','core','Review recorded sleep','Synthetic explanation',
  source_table,source_ref from public.core_timeline('e1500000-0000-4000-8000-000000000001',current_date-10,current_date)
  where source_table='wellness_entries';

insert into public.core_case_items(client_id,kind,title,body,education_topic)
values('e1500000-0000-4000-8000-000000000001','recommendation','Synthetic educational draft','Private staff rationale','wellness_log');
select set_config('axiom.core_item',(select id::text from public.core_case_items where title='Synthetic educational draft'),true);
do $$ begin
  if exists(select from public.core_client_guidance where item_id=current_setting('axiom.core_item')::uuid)
    then raise exception 'Draft published automatically'; end if;
  begin
    update public.core_case_items set state='approved' where id=current_setting('axiom.core_item')::uuid;
    raise exception 'Direct status modification accepted';
  exception when insufficient_privilege then null; end;
end $$;
select public.core_decide_item(current_setting('axiom.core_item')::uuid,'modify','Reviewed wording','Updated internal rationale',null);
select public.core_decide_item(current_setting('axiom.core_item')::uuid,'defer','Check again',null,current_date+1);
select public.core_decide_item(current_setting('axiom.core_item')::uuid,'approve','Safe educational message');

do $$ begin
  if (select count(*) from public.core_decisions where item_id=current_setting('axiom.core_item')::uuid)<>3
    then raise exception 'Decision history missing'; end if;
  if (select count(*) from public.core_client_guidance where item_id=current_setting('axiom.core_item')::uuid)<>1
    then raise exception 'Approved guidance not published exactly once'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1500000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.core_client_guidance where item_id=current_setting('axiom.core_item')::uuid)
    then raise exception 'Client accessed another client guidance'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1500000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if not exists(select from public.core_client_guidance where item_id=current_setting('axiom.core_item')::uuid and topic='wellness_log')
    then raise exception 'Approved owner guidance missing'; end if;
  if exists(select from public.core_case_items where id=current_setting('axiom.core_item')::uuid)
    then raise exception 'Client accessed private case notes'; end if;
end $$;
update public.guide_consents set core_enabled=false where client_id=auth.uid();

select set_config('request.jwt.claims','{"sub":"e1500000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.core_portfolio() where client_id='e1500000-0000-4000-8000-000000000001')
    or exists(select from public.core_case_items where id=current_setting('axiom.core_item')::uuid)
    or exists(select from public.core_timeline('e1500000-0000-4000-8000-000000000001',current_date-10,current_date))
    then raise exception 'CORE revocation did not remove access'; end if;
end $$;
reset role;
select 'CORE MFA, portfolio, sources, decision audit, guidance delivery, isolation and revocation assertions passed' as result;
