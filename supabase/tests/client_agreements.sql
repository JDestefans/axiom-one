-- Run within a transaction and roll back all fixtures.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e1900000-0000-4000-8000-000000000002','consent-consultant@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e1900000-0000-4000-8000-000000000002','Synthetic consultant','consultant');
insert into public.enrollment_requests(email,consultant_id) values
('consent-client@example.test','e1900000-0000-4000-8000-000000000002'),
('consent-other@example.test','e1900000-0000-4000-8000-000000000002');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e1900000-0000-4000-8000-000000000001','consent-client@example.test',now(),'{}'),
('e1900000-0000-4000-8000-000000000003','consent-other@example.test',now(),'{}');
update public.enrollment_requests e set status='sent',invited_user_id=u.id
from auth.users u where e.email=u.email and u.email in ('consent-client@example.test','consent-other@example.test');

insert into axiom_private.agreement_versions(kind,revision,title,summary,content,mandatory,effective_at,owner_approval_ref,legal_approval_ref) values
('synthetic_coaching',1,'Synthetic coaching','Fixture only','Required original text',true,now(),'fixture','fixture'),
('synthetic_coaching',2,'Synthetic coaching','Fixture future revision','Future text',true,now()+interval '1 day','fixture','fixture'),
('synthetic_optional',1,'Synthetic optional','Fixture only','Optional text',false,now(),'fixture','fixture');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e1900000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$
declare selected record;
begin
  begin
    perform public.activate_client('Synthetic client');
    raise exception 'Activation bypassed required agreement';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.agreement_catalog())<>2 then raise exception 'Current catalog incorrect'; end if;
  select * into selected from public.agreement_catalog() where mandatory;
  if selected.revision<>1 or selected.accepted_at is not null then raise exception 'Unexpected current agreement'; end if;
  begin
    perform public.accept_client_agreement(selected.id,selected.document_sha256,false);
    raise exception 'Accepted without affirmative consent';
  exception when insufficient_privilege then null; end;
  begin
    perform public.accept_client_agreement(selected.id,repeat('0',64),true);
    raise exception 'Accepted with wrong digest';
  exception when invalid_parameter_value then null; end;
  begin
    insert into axiom_private.agreement_acceptances(client_id,agreement_id) values(auth.uid(),selected.id);
    raise exception 'Direct receipt write allowed';
  exception when insufficient_privilege then null; end;
  perform public.accept_client_agreement(selected.id,selected.document_sha256,true);
  perform public.accept_client_agreement(selected.id,selected.document_sha256,true);
  perform public.activate_client('Synthetic client');
  if (select count(*) from public.agreement_catalog() where accepted_at is not null)<>1 then
    raise exception 'Receipt missing or optional bundled';
  end if;
end; $$;

select set_config('request.jwt.claims','{"sub":"e1900000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
  if exists(select from public.agreement_catalog() where accepted_at is not null) then
    raise exception 'Another client could read a receipt';
  end if;
end; $$;
select set_config('request.jwt.claims','{"sub":"e1900000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.agreement_catalog()) then raise exception 'Consultant could access the client catalog'; end if;
end; $$;

reset role;
insert into axiom_private.agreement_versions(kind,revision,title,summary,content,mandatory,effective_at,owner_approval_ref,legal_approval_ref) values
('synthetic_coaching',3,'Synthetic coaching','Fixture material change','Updated mandatory text',true,now(),'fixture','fixture');
do $$ begin
  begin
    update axiom_private.agreement_versions set content='Tampered' where kind='synthetic_coaching';
    raise data_exception using message='Version was mutable';
  exception when raise_exception then null; end;
end; $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e1900000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ begin
  if not exists(select from public.agreement_catalog() where revision=3 and mandatory and accepted_at is null and is_current)
    or not exists(select from public.agreement_catalog() where revision=1 and accepted_at is not null and not is_current)
    then raise exception 'Old receipt or new requirement missing'; end if;
end; $$;
reset role;
select 'Agreement version integrity, activation, receipts, affirmation and ownership passed' as result;
