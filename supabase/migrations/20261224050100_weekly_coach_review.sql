create table public.weekly_coach_reviews (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  week_of date not null,
  consultant_id uuid not null default auth.uid() references public.profiles(id),
  observation text not null check(length(btrim(observation)) between 1 and 1500),
  proposed_action text not null check(length(btrim(proposed_action)) between 1 and 600),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (client_id,week_of) references public.weekly_checkins(client_id,week_of) on delete cascade,
  unique(client_id,week_of,consultant_id)
);
create index weekly_coach_review_client on public.weekly_coach_reviews(client_id,week_of desc);
alter table public.weekly_coach_reviews enable row level security;
revoke all on public.weekly_coach_reviews from public,anon,authenticated;
grant select,insert(client_id,week_of,observation,proposed_action) on public.weekly_coach_reviews to authenticated;
create policy weekly_review_read on public.weekly_coach_reviews for select to authenticated
  using (axiom_private.can_read_intelligence(client_id)
    and (client_id=(select auth.uid()) or consultant_id=(select auth.uid())));
create policy weekly_review_publish on public.weekly_coach_reviews for insert to authenticated
  with check (consultant_id=(select auth.uid()) and axiom_private.is_staff()
    and axiom_private.can_read_intelligence(client_id));

create table public.weekly_review_responses (
  review_id uuid primary key references public.weekly_coach_reviews(id) on delete cascade,
  decision text not null check(decision in ('accepted','discuss')),
  created_at timestamptz not null default clock_timestamp()
);
alter table public.weekly_review_responses enable row level security;
revoke all on public.weekly_review_responses from public,anon,authenticated;
grant select,insert(review_id,decision) on public.weekly_review_responses to authenticated;
create policy weekly_response_read on public.weekly_review_responses for select to authenticated
  using (exists(select from public.weekly_coach_reviews r where r.id=review_id));
create policy weekly_response_record on public.weekly_review_responses for insert to authenticated
  with check (exists(select from public.weekly_coach_reviews r where r.id=review_id and r.client_id=(select auth.uid())));
