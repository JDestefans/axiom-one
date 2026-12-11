-- Fixtures contain synthetic events only and must be rolled back.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('e2000000-0000-4000-8000-000000000001','billing-client@example.test',now(),'{}'),
('e2000000-0000-4000-8000-000000000002','billing-admin@example.test',now(),'{}'),
('e2000000-0000-4000-8000-000000000003','billing-consultant@example.test',now(),'{}'),
('e2000000-0000-4000-8000-000000000004','billing-other@example.test',now(),'{}');
insert into public.profiles(id,display_name,role) values
('e2000000-0000-4000-8000-000000000001','Synthetic member','client'),
('e2000000-0000-4000-8000-000000000002','Synthetic administrator','admin'),
('e2000000-0000-4000-8000-000000000003','Synthetic consultant','consultant'),
('e2000000-0000-4000-8000-000000000004','Synthetic second member','client');
insert into axiom_private.sandbox_membership_plan(amount_minor,currency) values(1234,'USD');

select set_config('request.jwt.claims','{"sub":"e2000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$
declare target uuid := 'e2000000-0000-4000-8000-000000000001';
        event uuid := 'e2000000-0000-4000-8000-000000000010';
begin
  perform axiom_private.record_sandbox_membership_event(event,target,'renewal_paid',now()-interval '2 days',now()+interval '20 days',1234,'USD');
  perform axiom_private.record_sandbox_membership_event(event,target,'renewal_paid',now()-interval '2 days',now()+interval '20 days',1234,'USD');
  begin
    perform axiom_private.record_sandbox_membership_event(event,target,'payment_failed',now()-interval '2 days');
    raise exception 'Changed replay accepted';
  exception when invalid_parameter_value then null; end;
  perform axiom_private.record_sandbox_membership_event('e2000000-0000-4000-8000-000000000011',target,'payment_failed',now()-interval '3 days');
  perform axiom_private.record_sandbox_membership_event('e2000000-0000-4000-8000-000000000012',target,'cancel_scheduled',now()-interval '1 day',now()+interval '20 days');
  perform axiom_private.record_sandbox_membership_event('e2000000-0000-4000-8000-000000000013',target,'refund_issued',now(),null,1234,'USD');
  perform axiom_private.record_sandbox_membership_event('e2000000-0000-4000-8000-000000000014','e2000000-0000-4000-8000-000000000004','complimentary',now(),now()+interval '3 days');
end; $$;

set local role authenticated;
do $$ begin
  if public.sandbox_business_summary()->>'active_memberships'<>'2' or public.sandbox_business_summary()->>'paid_events'<>'1'
    then raise exception 'Sandbox summary double counted or omitted a membership'; end if;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.sandbox_business_summary();
    raise exception 'Administrative billing bypassed MFA';
  exception when insufficient_privilege then null; end;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
do $$ begin
  begin
    perform public.sandbox_business_summary();
    raise exception 'Consultant could read admin billing';
  exception when insufficient_privilege then null; end;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.sandbox_membership_account()->'membership'->>'status'<>'cancel_scheduled'
    or jsonb_array_length(public.sandbox_membership_account()->'events')<>4
    then raise exception 'Member history or state is incorrect'; end if;
  begin
    perform axiom_private.record_sandbox_membership_event(gen_random_uuid(),auth.uid(),'canceled',now());
    raise exception 'Client could forge billing events';
  exception when insufficient_privilege then null; end;
end; $$;
select set_config('request.jwt.claims','{"sub":"e2000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.sandbox_membership_account()->'membership'->>'status'<>'complimentary'
    or jsonb_array_length(public.sandbox_membership_account()->'events')<>1
    then raise exception 'Cross-client billing leakage'; end if;
end; $$;
reset role;
select 'Sandbox membership replay, ordering, cancellation, refund history, isolation and administrator MFA passed' as result;
