-- Synthetic RLS, integration and validation assertions. Run in a transaction ending in rollback.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e1300000-0000-4000-8000-000000000001','axiom-fuel-fixture-client@example.test',now(),'{}'),
('e1300000-0000-4000-8000-000000000002','axiom-fuel-fixture-staff@example.test',now(),'{}'),
('e1300000-0000-4000-8000-000000000003','axiom-fuel-fixture-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e1300000-0000-4000-8000-000000000001','Synthetic FUEL client','client'),
('e1300000-0000-4000-8000-000000000002','Synthetic FUEL consultant','consultant'),
('e1300000-0000-4000-8000-000000000003','Synthetic FUEL unrelated','client');
insert into public.client_assignments(client_id, consultant_id) values
('e1300000-0000-4000-8000-000000000001','e1300000-0000-4000-8000-000000000002');
insert into public.sharing_consents(client_id,granted,version) values
('e1300000-0000-4000-8000-000000000001',true,'development-v1');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.client_intelligence_consents(client_id,granted) values(auth.uid(),true);
insert into public.fuel_settings(client_id,units,age,formula_input,weight_kg,height_cm,
  body_fat_reliable,activity,exercise_kcal,goal,protein_basis,review_hold)
values(auth.uid(),'us',40,'male_constant',80,180,false,'light',50,'maintenance','current',false);
insert into public.fuel_entries(client_id,logged_on,meal,label,kcal,protein_g,water_ml) values
  (auth.uid(),current_date,'lunch','Synthetic meal',500,40,300),
  (auth.uid(),current_date,'dinner','Synthetic dinner',600,45,300);
insert into public.fuel_checkins(client_id,logged_on,complete_log,hunger,satiety,recovery,activity_minutes,symptoms)
values(auth.uid(),current_date,true,2,4,3,30,'Synthetic observation');
insert into public.fuel_library(client_id,name,kind,items) values(auth.uid(),'Synthetic food','food',
  '[{"label":"Synthetic meal","meal":"lunch","kcal":500,"protein_g":40,"carbs_g":0,"fat_g":0,"fiber_g":0,"water_ml":300,"sodium_mg":0,"potassium_mg":0,"magnesium_mg":0}]');
do $$ begin
  begin
    insert into public.fuel_plans(client_id,goal,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,protein_basis,rationale)
      values(auth.uid(),'maintenance',2000,120,254,56,28,2400,'current','Synthetic missing baseline');
    raise exception 'Missing baseline permitted a proposal';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.apex_baseline_events(client_id,action,starts_on,ends_on,rationale)
      values(auth.uid(),'waive',current_date,current_date+13,'Synthetic unauthorized waiver');
    raise exception 'Client waived own baseline';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.fuel_consents(client_id,granted) values(auth.uid(),true);
select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
insert into public.apex_baseline_events(client_id,action,starts_on,ends_on,rationale)
values('e1300000-0000-4000-8000-000000000001','waive',current_date,current_date+13,'Synthetic consultant reviewed waiver');
select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.fuel_consents set granted=false where client_id=auth.uid();
insert into public.fuel_plans(client_id,goal,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,protein_basis,rationale)
values(auth.uid(),'maintenance',2000,120,254,56,28,2400,'current','Synthetic plan');
select set_config('axiom.fuel_plan',(select id::text from public.fuel_plans where client_id=auth.uid()),true);

do $$
begin
  if not exists (select from public.fuel_daily_totals(auth.uid(),current_date,current_date) where kcal=1100 and protein_g=85 and water_ml=600) then
    raise exception 'Daily aggregates failed';
  end if;
  begin
    insert into public.fuel_plans(client_id,goal,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,protein_basis,rationale)
      values(auth.uid(),'maintenance',900,50,120,40,20,2000,'current','Synthetic invalid plan');
    raise exception 'Unsafe plan accepted';
  exception when check_violation then null; end;
  begin
    insert into public.fuel_plan_decisions(plan_id,actor_role,decision)
      values(current_setting('axiom.fuel_plan')::uuid,'consultant','approve');
    raise exception 'Client spoofed consultant approval';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.fuel_library(client_id,name,kind,items)
      values(auth.uid(),'Invalid','food','[{"label":"x","kcal":-9}]');
    raise exception 'Malformed template accepted';
  exception when check_violation then null; end;
end $$;
insert into public.fuel_plan_decisions(plan_id,actor_role,decision)
values(current_setting('axiom.fuel_plan')::uuid,'client','approve');

select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if public.fuel_context_allowed('e1300000-0000-4000-8000-000000000001') or exists(select from public.fuel_review_queue()
  where client_id='e1300000-0000-4000-8000-000000000001') then raise exception 'Prior scopes exposed FUEL'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.fuel_consents set granted=true where client_id=auth.uid();

select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.fuel_context_allowed('e1300000-0000-4000-8000-000000000001') then raise exception 'AAL1 consultant could read context'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if not exists(select from public.fuel_review_queue() where client_id='e1300000-0000-4000-8000-000000000001' and pending_plans=1 and symptom_checkins=1) then
    raise exception 'Authorized queue missing';
  end if;
  if not public.fuel_context_allowed('e1300000-0000-4000-8000-000000000001') then raise exception 'Authorized context missing'; end if;
  if axiom_private.can_read_bio('e1300000-0000-4000-8000-000000000001') then raise exception 'FUEL expanded BIO consent'; end if;
  begin
    insert into public.fuel_entries(client_id,logged_on,meal,label,kcal)
      values('e1300000-0000-4000-8000-000000000001',current_date,'lunch','Unowned',500);
    raise exception 'Consultant wrote client food log';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.fuel_plan_decisions(plan_id,actor_role,decision,feedback)
values(current_setting('axiom.fuel_plan')::uuid,'consultant','approve','Synthetic feedback');
do $$ begin
  if (select count(*) from public.fuel_plan_decisions where plan_id=current_setting('axiom.fuel_plan')::uuid)<>2 then
    raise exception 'Dual approval history missing'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.fuel_entries where client_id='e1300000-0000-4000-8000-000000000001') then raise exception 'Cross-client read'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.fuel_consents set granted=false where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e1300000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.apex_baseline_events) or public.fuel_context_allowed('e1300000-0000-4000-8000-000000000001') or exists(select from public.fuel_plan_decisions
    where plan_id=current_setting('axiom.fuel_plan')::uuid) then raise exception 'FUEL revocation failed'; end if;
end $$;
reset role;
select 'AXIOM FUEL validation, aggregates, ownership, MFA, consent and approval assertions passed' as result;
