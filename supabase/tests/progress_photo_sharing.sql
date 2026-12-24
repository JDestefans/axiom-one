insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e5100000-0000-4000-8000-000000000001','photo-owner@example.test',now(),'{}'),
('e5100000-0000-4000-8000-000000000002','photo-coach@example.test',now(),'{}'),
('e5100000-0000-4000-8000-000000000003','photo-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e5100000-0000-4000-8000-000000000001','Synthetic owner','client'),
('e5100000-0000-4000-8000-000000000002','Synthetic coach','consultant'),
('e5100000-0000-4000-8000-000000000003','Unassigned coach','consultant');
insert into public.client_assignments(client_id,consultant_id) values
('e5100000-0000-4000-8000-000000000001','e5100000-0000-4000-8000-000000000002');
insert into public.sharing_consents(client_id,granted,version) values
('e5100000-0000-4000-8000-000000000001',true,'development-v1');
insert into public.client_intelligence_consents(client_id,granted) values
('e5100000-0000-4000-8000-000000000001',true);
insert into storage.objects(id,bucket_id,name) values
('e5100000-0000-4000-8000-000000000011','client-progress-private','e5100000-0000-4000-8000-000000000001/shared.jpg'),
('e5100000-0000-4000-8000-000000000012','client-progress-private','e5100000-0000-4000-8000-000000000001/private.jpg');

insert into axiom_private.progress_photo_pilot_clients(client_id)
values('e5100000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from storage.objects where bucket_id='client-progress-private') then raise exception 'Photos were visible before grant'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.progress_photo_shares(object_id,object_name,client_id,consultant_id)
values('e5100000-0000-4000-8000-000000000011','e5100000-0000-4000-8000-000000000001/shared.jpg',auth.uid(),'e5100000-0000-4000-8000-000000000002');
do $$ begin
  begin
    insert into public.progress_photo_shares(object_id,object_name,client_id,consultant_id)
    values('e5100000-0000-4000-8000-000000000012','e5100000-0000-4000-8000-000000000001/private.jpg',auth.uid(),'e5100000-0000-4000-8000-000000000003');
    raise exception 'Unassigned coach grant accepted';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if exists(select from public.progress_photo_shares) then raise exception 'AAL1 coach saw photo grants'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if not exists(select from public.progress_photo_shares where object_id='e5100000-0000-4000-8000-000000000011')
    or exists(select from public.progress_photo_shares where object_id='e5100000-0000-4000-8000-000000000012') then raise exception 'Photo grant was not scoped to one image'; end if;
  if exists(select from storage.objects where bucket_id='client-progress-private') then raise exception 'Coach could bypass the photo endpoint'; end if;
  delete from storage.objects where id='e5100000-0000-4000-8000-000000000011';
  if found then raise exception 'Coach could delete a client photo'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
update public.client_intelligence_consents set granted=false where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.progress_photo_shares where object_id='e5100000-0000-4000-8000-000000000011') then raise exception 'Revoked consent exposed a shared photo'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
delete from public.progress_photo_shares where client_id=auth.uid();
update public.client_intelligence_consents set granted=true where client_id=auth.uid();
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  if exists(select from public.progress_photo_shares where object_id='e5100000-0000-4000-8000-000000000011') then raise exception 'Revoked photo grant still exposed the photo'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"e5100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
insert into public.progress_photo_shares(object_id,object_name,client_id,consultant_id)
values('e5100000-0000-4000-8000-000000000011','e5100000-0000-4000-8000-000000000001/shared.jpg',auth.uid(),'e5100000-0000-4000-8000-000000000002');
delete from storage.objects where id='e5100000-0000-4000-8000-000000000011';
do $$ begin
  if exists(select from public.progress_photo_shares) then raise exception 'Photo deletion did not remove grants'; end if;
end $$;
reset role;
select 'Progress photo privacy, scoped sharing, assignment, MFA, consent, revocation and deletion passed' as result;
