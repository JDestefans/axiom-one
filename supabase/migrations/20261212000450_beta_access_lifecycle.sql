create table axiom_private.beta_access_events (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('suspend','reactivate','terminate')),
  reason text not null check (reason in ('participant_request','operational_review','security_review','beta_ended')),
  recorded_at timestamptz not null default clock_timestamp()
);
create index beta_access_events_recent on axiom_private.beta_access_events(client_id,id desc);
alter table axiom_private.beta_access_events enable row level security;
revoke all on axiom_private.beta_access_events from public,anon,authenticated,service_role;

create function axiom_private.manage_beta_access(target uuid, action_value text, reason_value text) returns void
language plpgsql security definer set search_path='' as $$
declare previous_action text;
declare was_active boolean;
begin
  if not axiom_private.beta_admin() then raise exception 'Administrator MFA required' using errcode='42501'; end if;
  select active into was_active from public.profiles where id=target and role='client' for update;
  if not found or axiom_private.membership_classification(target)<>'private_beta' then
    raise exception 'Private beta participant unavailable' using errcode='22023';
  end if;
  select action into previous_action from axiom_private.beta_access_events where client_id=target order by id desc limit 1;
  if previous_action='terminate' then raise exception 'Beta access has ended' using errcode='42501'; end if;
  if action_value='reactivate' then
    if previous_action is distinct from 'suspend' or was_active or not axiom_private.beta_requirements_met(target) then
      raise exception 'Participant must be suspended and meet the current beta requirements' using errcode='42501';
    end if;
  elsif action_value='suspend' then
    if not was_active then raise exception 'Participant is already inactive' using errcode='22023'; end if;
  elsif action_value is distinct from 'terminate' then
    raise exception 'Unsupported access action' using errcode='22023';
  end if;
  insert into axiom_private.beta_access_events(client_id,actor_id,action,reason) values(target,auth.uid(),action_value,reason_value);
  update public.profiles set active=(action_value='reactivate') where id=target;
end $$;

create function axiom_private.beta_access_history() returns setof axiom_private.beta_access_events
language plpgsql stable security definer set search_path='' as $$
begin
  if not axiom_private.beta_admin() then raise exception 'Administrator MFA required' using errcode='42501'; end if;
  return query select * from axiom_private.beta_access_events order by id desc limit 200;
end $$;

create function public.manage_beta_access(target uuid, action_value text, reason_value text) returns void
language sql security invoker set search_path='' as $$
  select axiom_private.manage_beta_access(target,action_value,reason_value)
$$;
create function public.beta_access_history() returns setof jsonb
language sql stable security invoker set search_path='' as $$
  select to_jsonb(event) from axiom_private.beta_access_history() event
$$;
revoke all on function public.manage_beta_access(uuid,text,text),public.beta_access_history(),
  axiom_private.manage_beta_access(uuid,text,text),axiom_private.beta_access_history() from public,anon,authenticated,service_role;
grant execute on function public.manage_beta_access(uuid,text,text),public.beta_access_history(),
  axiom_private.manage_beta_access(uuid,text,text),axiom_private.beta_access_history() to authenticated;
