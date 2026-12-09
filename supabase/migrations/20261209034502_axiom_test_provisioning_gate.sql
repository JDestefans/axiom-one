alter table public.enrollment_requests add column manual_test boolean not null default false;
create function axiom_private.claim_test_request(target uuid) returns text language plpgsql security definer set search_path='' as $$ declare r public.enrollment_requests%rowtype; begin
if not axiom_private.is_staff() or not exists(select 1 from public.profiles where id=auth.uid() and role='admin' and active) then raise exception 'Administrator MFA required'; end if;
select * into r from public.enrollment_requests where id=target and consultant_id=auth.uid() and status='pending' for update;
if not found then raise exception 'Pending request required'; end if;
if exists(select 1 from auth.users where lower(email)=r.email) then raise exception 'Account already exists'; end if;
update public.enrollment_requests set status='sending',manual_test=true,delivery_started_at=now() where id=target;
return r.email; end $$;
revoke all on function axiom_private.claim_test_request(uuid) from public,anon,authenticated;
grant execute on function axiom_private.claim_test_request(uuid) to authenticated;
create function public.claim_test_request(target uuid) returns text language sql security invoker set search_path='' as $$ select axiom_private.claim_test_request(target) $$;
revoke all on function public.claim_test_request(uuid) from public,anon,authenticated;
grant execute on function public.claim_test_request(uuid) to authenticated;
create function axiom_private.require_changed_test_password() returns trigger language plpgsql security definer set search_path='' as $$ begin
if new.role='client' and exists(select 1 from public.enrollment_requests e join auth.users u on u.id=e.invited_user_id where e.invited_user_id=new.id and e.manual_test and e.status='sent' and (u.raw_app_meta_data->>'axiom_temporary_password')='true') then raise exception 'Change temporary password before activation'; end if; return new; end $$;
revoke all on function axiom_private.require_changed_test_password() from public,anon,authenticated;
create trigger test_password_activation_gate before insert on public.profiles for each row execute function axiom_private.require_changed_test_password();
