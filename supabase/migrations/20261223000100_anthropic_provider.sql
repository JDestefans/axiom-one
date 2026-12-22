alter table public.guide_turns drop constraint guide_turns_provider_check,
  add constraint guide_turns_provider_check check(provider in ('synthetic','openai-compatible','anthropic','fallback'));
alter table public.guide_usage drop constraint guide_usage_requested_provider_check,
  add constraint guide_usage_requested_provider_check check(requested_provider in ('synthetic','openai-compatible','anthropic'));

drop policy guide_turn_add on public.guide_turns;
create policy guide_turn_add on public.guide_turns for insert to authenticated with check (
  axiom_private.guide_allowed(client_id,'guide') and exists (
    select 1 from public.guide_usage u where u.id=usage_id and u.actor_id=(select auth.uid()) and u.service='guide'
      and u.created_at>statement_timestamp()-interval '10 minutes'
      and (u.requested_provider=provider or (u.requested_provider in ('openai-compatible','anthropic') and provider='fallback'))
  )
);

create or replace function axiom_private.reserve_guide(target uuid,service_name text,provider_name text) returns uuid
language plpgsql security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
  result uuid;
  monthly_cap integer;
  charge integer := 0;
begin
  if not coalesce(axiom_private.guide_allowed(target,service_name),false) then
    raise exception 'AI access unavailable' using errcode='42501';
  end if;
  if provider_name in ('openai-compatible','anthropic') then
    perform pg_advisory_xact_lock(hashtextextended('axiom-guide-monthly',0));
    select monthly_micros,request_micros into monthly_cap,charge from axiom_private.guide_budget where singleton;
    if coalesce(charge,0)<=0 or coalesce(monthly_cap,0)<=0 or charge+coalesce((
      select sum(u.cost_reservation_micros) from public.guide_usage u
      where u.created_at>=date_trunc('month',statement_timestamp())
    ),0)>monthly_cap then raise exception 'Remote AI budget unavailable' using errcode='P0003'; end if;
  elsif provider_name<>'synthetic' then
    raise exception 'Unknown AI provider' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,23));
  if (select count(*) from public.guide_usage u where u.actor_id=actor and u.created_at>=statement_timestamp()-interval '1 hour')>=5
    or (select coalesce(sum(u.token_reservation),0) from public.guide_usage u where u.actor_id=actor
      and u.created_at>=statement_timestamp()-interval '24 hours')+768>15360 then
    raise exception 'AI usage limit reached' using errcode='P0003';
  end if;
  insert into public.guide_usage(actor_id,service,requested_provider,token_reservation,cost_reservation_micros)
    values(actor,service_name,provider_name,768,charge) returning id into result;
  return result;
end $$;
