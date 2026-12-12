-- Run in a transaction in a synthetic database and roll back.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e2100000-0000-4000-8000-000000000001','beta-admin@example.test',now(),'{}'),
('e2100000-0000-4000-8000-000000000002','beta-consultant@example.test',now(),'{}'),
('e2100000-0000-4000-8000-000000000003','beta-sandbox@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e2100000-0000-4000-8000-000000000001','Synthetic beta admin','admin'),
('e2100000-0000-4000-8000-000000000002','Synthetic beta consultant','consultant'),
('e2100000-0000-4000-8000-000000000003','Synthetic sandbox','client');
insert into public.enrollment_requests(id,email,consultant_id) values
('e2100000-0000-4000-8000-000000000010','beta-invited@example.test','e2100000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.assign_membership('e2100000-0000-4000-8000-000000000010','invitation','private_beta');
    raise exception 'AAL1 could classify a beta invitation';
  exception when insufficient_privilege then null; end;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select public.assign_membership('e2100000-0000-4000-8000-000000000010','invitation','private_beta');
select public.beta_configure_flag('beta_feedback','private_beta',true);

reset role;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e2100000-0000-4000-8000-000000000004','beta-invited@example.test',now(),'{}');
update public.enrollment_requests set status='sent',invited_user_id='e2100000-0000-4000-8000-000000000004'
where id='e2100000-0000-4000-8000-000000000010';
insert into axiom_private.agreement_versions(kind,revision,title,summary,content,mandatory,effective_at,owner_approval_ref,legal_approval_ref,audience)
select kind,1,kind,'Fixture only','Synthetic approved fixture',true,now(),'fixture','fixture','private_beta'
from unnest(axiom_private.beta_required_kinds()) kind;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.agreement_catalog()) or public.beta_feature_access('beta_feedback',true) then
    raise exception 'Sandbox could access beta terms or a beta feature';
  end if;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$
declare term record;
begin
  if public.beta_entry_status()->>'classification'<>'private_beta' then raise exception 'Beta invite classification missing'; end if;
  begin
    perform public.beta_confirm_adult(false);
    raise exception 'Missing affirmative eligibility could pass';
  exception when insufficient_privilege then null; end;
  perform public.beta_confirm_adult(true);
  if (select count(*) from public.agreement_catalog())<>8 then raise exception 'Beta terms not scoped correctly'; end if;
  for term in select * from public.agreement_catalog() loop
    perform public.accept_client_agreement(term.id,term.document_sha256,true);
  end loop;
  begin
    perform public.activate_client('Synthetic private beta');
    raise exception 'Closed release gate could be bypassed';
  exception when insufficient_privilege then null; end;
end; $$;
reset role;
update axiom_private.beta_release_gate set enabled=true,approval_reference='synthetic authorization fixture';

set local role authenticated;
select public.activate_client('Synthetic private beta');
do $$
declare report uuid;
        sample text := 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMwWz4DAAKMAXY7yYEhAAAAAElFTkSuQmCC';
begin
  if not public.beta_feature_access('beta_feedback',true) then raise exception 'Eligible active beta could not access feedback'; end if;
  begin
    perform public.beta_submit_feedback('bug','Fixture issue',null,'0.8.3','web',sample,false);
    raise exception 'Screenshot could be shared without permission';
  exception when invalid_parameter_value then null; end;
  report:=public.beta_submit_feedback('bug','Synthetic screenshot',null,'0.8.3','web',sample,true);
  perform set_config('fixture.report',report::text,true);
  if not exists(select from public.beta_my_feedback()) then raise exception 'Feedback history unavailable'; end if;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.beta_feedback_inbox()) or public.beta_feedback_screenshot(current_setting('fixture.report')::uuid) is not null then
    raise exception 'Consultant received data before sharing was granted';
  end if;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
update public.sharing_consents set granted=true where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
select public.beta_review_feedback(current_setting('fixture.report')::uuid,'request','high','resolved');
do $$ begin
  if public.beta_feedback_screenshot(current_setting('fixture.report')::uuid) is null then raise exception 'Authorized screenshot unavailable'; end if;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
select public.beta_withdraw_screenshot(current_setting('fixture.report')::uuid);
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select public.beta_configure_flag('experiment','selected',true);
select public.beta_assign_flag('experiment','e2100000-0000-4000-8000-000000000004',true);
do $$ begin
  if public.beta_feedback_screenshot(current_setting('fixture.report')::uuid) is not null then raise exception 'Screenshot withdrawal did not remove access'; end if;
  if jsonb_array_length(public.beta_admin_workspace()->'audit')<>2 then raise exception 'Classification history was incomplete'; end if;
end; $$;
select public.assign_membership('e2100000-0000-4000-8000-000000000003','client','complimentary');
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.beta_entry_status()->>'classification'<>'complimentary' or public.beta_feature_access('experiment',false) then
    raise exception 'Complimentary classification or experiment isolation failed';
  end if;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if not public.beta_feature_access('experiment',true) then raise exception 'Selected participant could not use experiment'; end if;
end; $$;
reset role;
do $$ begin
  if axiom_private.commercial_billing_eligible('e2100000-0000-4000-8000-000000000003') then
    raise exception 'Complimentary account unexpectedly eligible for billing';
  end if;
end; $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select public.assign_membership('e2100000-0000-4000-8000-000000000003','client','commercial');
reset role;
do $$ begin
  if axiom_private.commercial_billing_eligible('e2100000-0000-4000-8000-000000000003')
    or exists(select from axiom_private.sandbox_membership_events where client_id='e2100000-0000-4000-8000-000000000003') then
    raise exception 'Commercial classification without explicit acceptance triggered billing';
  end if;
end; $$;
insert into axiom_private.agreement_versions(kind,revision,title,summary,content,mandatory,effective_at,owner_approval_ref,legal_approval_ref,audience)
values('private_beta_participation',2,'Synthetic amended beta terms','Fixture only','Updated fixture',true,now(),'fixture','fixture','private_beta');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$
declare term record;
begin
  if public.beta_feature_access('experiment',false) or axiom_private.can_read_client(auth.uid()) then
    raise exception 'A new required version did not reapply the gate';
  end if;
  select * into term from public.agreement_catalog() where kind='private_beta_participation' and is_current;
  perform public.accept_client_agreement(term.id,term.document_sha256,true);
  if not public.beta_feature_access('experiment',false) then raise exception 'Reacceptance did not restore access'; end if;
end; $$;
reset role;
update axiom_private.beta_release_gate set enabled=false;
set local role authenticated;
do $$ begin
  if public.beta_feature_access('experiment',true) or axiom_private.can_read_client(auth.uid()) then
    raise exception 'Release closure did not prevent beta feature and record access';
  end if;
end; $$;
reset role;
update axiom_private.beta_release_gate set enabled=true;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.manage_beta_access('e2100000-0000-4000-8000-000000000004','suspend','operational_review');
    raise exception 'AAL1 could suspend a participant';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select public.manage_beta_access('e2100000-0000-4000-8000-000000000004','suspend','security_review');
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if axiom_private.can_read_client(auth.uid()) or public.beta_feature_access('experiment',false) then
    raise exception 'Suspended participant retained access with an existing session';
  end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select public.manage_beta_access('e2100000-0000-4000-8000-000000000004','reactivate','operational_review');
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if not public.beta_feature_access('experiment',false) then raise exception 'Reactivation did not restore eligible access'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e2100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select public.manage_beta_access('e2100000-0000-4000-8000-000000000004','terminate','participant_request');
do $$ begin
  if (select count(*) from public.beta_access_history())<>3 then raise exception 'Access audit incomplete'; end if;
  begin
    perform public.manage_beta_access('e2100000-0000-4000-8000-000000000004','reactivate','operational_review');
    raise exception 'Terminated access could be reactivated';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'Beta invitation, adult attestation, agreements, MFA, account classes, visibility, feedback permissions and access lifecycle passed' as result;
