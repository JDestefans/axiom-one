create function axiom_private.activate_client(display text) returns void language plpgsql security definer set search_path='' as $$
declare r public.enrollment_requests%rowtype; uid uuid:=auth.uid();
begin
if uid is null or length(btrim(coalesce(display,''))) not between 1 and 100 then raise exception 'Invalid activation'; end if;
if exists(select 1 from public.profiles where id=uid) then raise exception 'Profile already exists'; end if;
select e.* into r from public.enrollment_requests e join auth.users u on u.id=e.invited_user_id where e.invited_user_id=uid and e.status='sent' and u.email_confirmed_at is not null and lower(u.email)=e.email for update of e;
if not found then raise exception 'No valid invitation'; end if;
if not exists(select 1 from public.profiles where id=r.consultant_id and active and role in ('admin','consultant')) then raise exception 'Consultant unavailable'; end if;
insert into public.profiles(id,display_name,role) values(uid,btrim(display),'client');
insert into public.client_assignments(client_id,consultant_id) values(uid,r.consultant_id);
insert into public.sharing_consents(client_id,granted,version) values(uid,false,'development-v1');
update public.enrollment_requests set status='accepted' where id=r.id;
end; $$;
revoke all on function axiom_private.activate_client(text) from public,anon,authenticated;
grant execute on function axiom_private.activate_client(text) to authenticated;
create function public.activate_client(display text) returns void language sql security invoker set search_path='' as $$ select axiom_private.activate_client(display) $$;
revoke all on function public.activate_client(text) from public,anon,authenticated;
grant execute on function public.activate_client(text) to authenticated;
