create table axiom_private.claude_pilot_budget (
  actor_id uuid primary key references public.profiles(id) on delete cascade,
  remaining_micros integer not null check (remaining_micros >= 0),
  request_micros integer not null check (request_micros > 0)
);
alter table axiom_private.claude_pilot_budget enable row level security;
revoke all on axiom_private.claude_pilot_budget from public,anon,authenticated;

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
  if provider_name='anthropic' then
    if service_name<>'guide' or target is distinct from actor then
      raise exception 'Claude pilot access unavailable' using errcode='42501';
    end if;
    update axiom_private.claude_pilot_budget b
      set remaining_micros=b.remaining_micros-b.request_micros
      where b.actor_id=actor and b.remaining_micros>=b.request_micros
      returning b.request_micros into charge;
    if not found then raise exception 'Claude pilot budget unavailable' using errcode='P0003'; end if;
  elsif provider_name='openai-compatible' then
    perform pg_advisory_xact_lock(hashtextextended('axiom-guide-monthly',0));
    select monthly_micros,request_micros into monthly_cap,charge from axiom_private.guide_budget where singleton;
    if coalesce(charge,0)<=0 or coalesce(monthly_cap,0)<=0 or charge+coalesce((
      select sum(u.cost_reservation_micros) from public.guide_usage u
      where u.requested_provider='openai-compatible' and u.created_at>=date_trunc('month',statement_timestamp())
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
