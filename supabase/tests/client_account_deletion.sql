-- Run inside a transaction ending in rollback.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e1800000-0000-4000-8000-000000000001','mobile-deletion-fixture@example.test',now(),'{}'),
('e1800000-0000-4000-8000-000000000002','mobile-isolation-fixture@example.test',now(),'{}'),
('e1800000-0000-4000-8000-000000000003','mobile-consultant-fixture@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e1800000-0000-4000-8000-000000000001','Synthetic account','client'),
('e1800000-0000-4000-8000-000000000002','Synthetic other account','client'),
('e1800000-0000-4000-8000-000000000003','Synthetic consultant','consultant');
insert into public.client_assignments(client_id,consultant_id) values
('e1800000-0000-4000-8000-000000000001','e1800000-0000-4000-8000-000000000003');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e1800000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.client_account_deletion_requests(client_id) values(auth.uid());
do $$ begin
  if not exists(select from public.client_account_deletion_requests) then raise exception 'Owner request missing'; end if;
  begin
    update public.client_account_deletion_requests set requested_at=now();
    raise exception 'Client changed request metadata';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims','{"sub":"e1800000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.client_account_deletion_requests) then raise exception 'Cross-client request read'; end if;
  begin
    insert into public.client_account_deletion_requests(client_id) values('e1800000-0000-4000-8000-000000000001');
    raise exception 'Cross-client request insert';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims','{"sub":"e1800000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.client_account_deletion_requests) then raise exception 'Consultant request read'; end if;
end $$;
reset role;
select 'Owner request, immutable metadata, cross-client and consultant isolation passed' as result;
