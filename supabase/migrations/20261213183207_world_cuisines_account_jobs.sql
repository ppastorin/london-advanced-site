begin;

alter table la_private.account_requests add column lease_id uuid;
alter table la_private.account_requests add column last_error text;
create index la_closure_job_schedule on la_private.account_requests (run_after, id)
  where kind = 'closure' and status in ('queued', 'processing');

alter table la_private.notification_jobs add column lease_id uuid;
alter table la_private.notification_jobs add column failed_at timestamptz;
alter table la_private.notification_jobs add column last_error text;
create index la_reports_limit_expiry on la_private.report_limits (bucket);

create table la_private.account_support_audit (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references la_private.account_requests(id),
  owner_subject text not null,
  action text not null check (action in ('view_export', 'complete_export', 'retry_closure')),
  reason text,
  created_at timestamptz not null default now()
);
create index la_account_support_audit_requests on la_private.account_support_audit (request_id);
alter table la_private.account_support_audit enable row level security;
revoke all on la_private.account_support_audit from public, anon, authenticated, service_role;

create function la_private.la_claim_closure_jobs(max_items integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  update la_private.account_requests set status = 'needs_attention', lease_id = null, last_error = 'retry_limit'
    where kind = 'closure' and status in ('queued','processing') and run_after <= now() and attempts >= 6;
  with candidates as (
    select q.id from la_private.account_requests q
    left join la_private.member_profiles p on p.member_id = q.member_id
    where q.kind = 'closure' and q.status in ('queued','processing') and q.run_after <= now()
      and q.attempts < 6 and (q.member_id is null or p.state = 'closing')
    order by q.run_after, q.id limit greatest(1, least(max_items, 5)) for update of q skip locked
  ), leased as (
    update la_private.account_requests q set lease_id = gen_random_uuid(), status = 'processing',
      attempts = attempts + 1, run_after = now() + interval '2 minutes'
    from candidates c where q.id = c.id returning q.id, q.member_id, q.lease_id
  ) select coalesce(jsonb_agg(to_jsonb(leased)), '[]'::jsonb) into result from leased;
  return result;
end;
$$;
revoke all on function la_private.la_claim_closure_jobs(integer) from public, anon, authenticated, service_role;
grant execute on function la_private.la_claim_closure_jobs(integer) to service_role;

create function la_private.la_finish_closure_job(operation uuid, lease uuid, outcome text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if outcome is null or outcome not in ('completed','auth_retry') then
    raise exception using errcode = '22023', message = 'invalid_job_outcome';
  end if;
  if outcome = 'completed' then
    update la_private.account_requests set status = 'completed', lease_id = null, last_error = null, completed_at = now()
      where id = operation and kind = 'closure' and status = 'processing' and lease_id = lease and member_id is null;
  else
    update la_private.account_requests set status = case when attempts >= 6 then 'needs_attention' else 'queued' end,
      lease_id = null, last_error = outcome, run_after = now() + interval '5 minutes' * attempts
      where id = operation and kind = 'closure' and status = 'processing' and lease_id = lease;
  end if;
  return found;
end;
$$;
revoke all on function la_private.la_finish_closure_job(uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_finish_closure_job(uuid,uuid,text) to service_role;

create function la_private.la_claim_review_notifications(max_items integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  delete from la_private.report_limits where bucket < now() - interval '2 days';
  update la_private.notification_jobs set failed_at = now(), last_error = 'retry_limit', lease_id = null
    where sent_at is null and failed_at is null and run_after <= now() and attempts >= 6;
  with candidates as (
    select job.id from la_private.notification_jobs job
    join la_private.member_profiles p on p.member_id = job.member_id and p.state <> 'closing'
    join auth.users u on u.id = p.member_id and u.email_confirmed_at is not null and u.email is not null
    where job.sent_at is null and job.failed_at is null and job.run_after <= now() and job.attempts < 6
    order by job.run_after, job.id limit greatest(1, least(max_items, 5)) for update of job skip locked
  ), leased as (
    update la_private.notification_jobs job set lease_id = gen_random_uuid(), attempts = attempts + 1,
      run_after = now() + interval '2 minutes'
    from candidates c where job.id = c.id returning job.id, job.member_id, job.decision_id, job.lease_id, job.kind
  ), recipients as (
    select l.id, l.lease_id, l.kind, u.email, p.locale, r.venue_id, a.action
    from leased l join auth.users u on u.id = l.member_id
    join la_private.member_profiles p on p.member_id = u.id
    join la_private.moderation_decisions a on a.id = l.decision_id
    left join la_private.reviews r on r.id = a.review_id
  ) select coalesce(jsonb_agg(to_jsonb(recipients)), '[]'::jsonb) into result from recipients;
  return result;
end;
$$;
revoke all on function la_private.la_claim_review_notifications(integer) from public, anon, authenticated, service_role;
grant execute on function la_private.la_claim_review_notifications(integer) to service_role;

create function la_private.la_finish_review_notification(operation uuid, lease uuid, outcome text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if outcome is null or outcome not in ('sent','delivery_retry','delivery_rejected') then
    raise exception using errcode = '22023', message = 'invalid_job_outcome';
  end if;
  update la_private.notification_jobs set lease_id = null,
    sent_at = case when outcome = 'sent' then now() end,
    last_error = case when outcome <> 'sent' then outcome end,
    failed_at = case when outcome = 'delivery_rejected' or (outcome = 'delivery_retry' and attempts >= 6) then now() end,
    run_after = now() + interval '5 minutes' * attempts
  where id = operation and sent_at is null and failed_at is null and lease_id = lease;
  return found;
end;
$$;
revoke all on function la_private.la_finish_review_notification(uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_finish_review_notification(uuid,uuid,text) to service_role;

create function la_private.la_open_account_export(studio_subject text, request_ref uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  subject uuid;
  result jsonb;
begin
  perform la_private.require_world_owner(studio_subject);
  select q.member_id into subject from la_private.account_requests q where q.id = request_ref and q.kind = 'export'
    and q.status in ('queued','processing','needs_attention') for update;
  if subject is null then raise exception using errcode = '22023', message = 'account_unavailable'; end if;
  select jsonb_build_object('requestId', request_ref, 'createdAt', now(), 'member',
    jsonb_build_object('email', u.email, 'emailConfirmedAt', u.email_confirmed_at, 'joinedAt', u.created_at, 'firstName', p.first_name,
      'lastName', p.last_name, 'locale', p.locale, 'state', p.state),
    'acceptance', (select coalesce(jsonb_agg(jsonb_build_object('version', a.version, 'locale', a.locale, 'acceptedAt', a.accepted_at)), '[]'::jsonb)
      from la_private.terms_acceptance a where a.member_id = subject),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('venueId', r.venue_id, 'status', r.state, 'text', v.body, 'visitMonth', v.visit_month,
      'overall', v.overall, 'location', v.location, 'variety', v.variety, 'quality', v.quality, 'value', v.value, 'submittedAt', v.created_at,
      'published', r.approved_revision_id is not distinct from v.id)), '[]'::jsonb)
      from la_private.reviews r join la_private.review_revisions v on v.review_id = r.id where r.member_id = subject),
    'appeals', (select coalesce(jsonb_agg(jsonb_build_object('venueId', r.venue_id, 'status', a.state, 'text', a.details, 'submittedAt', a.created_at)), '[]'::jsonb)
      from la_private.review_appeals a join la_private.reviews r on r.id = a.review_id where r.member_id = subject),
    'cases', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'status', q.status, 'createdAt', q.created_at)), '[]'::jsonb)
      from la_private.account_requests q where q.member_id = subject))
  into result from auth.users u join la_private.member_profiles p on p.member_id = u.id where u.id = subject and p.state <> 'closing';
  if result is null then raise exception using errcode = '42501', message = 'account_unavailable'; end if;
  insert into la_private.account_support_audit (request_id, owner_subject, action) values (request_ref, studio_subject, 'view_export');
  return result;
end;
$$;
revoke all on function la_private.la_open_account_export(text,uuid) from public, anon, authenticated, service_role;
grant execute on function la_private.la_open_account_export(text,uuid) to service_role;

create function la_private.la_resolve_account_request(studio_subject text, request_ref uuid, new_action text, explanation text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform la_private.require_world_owner(studio_subject);
  if explanation is null or char_length(btrim(explanation)) not between 1 and 1000 or new_action is null
    or new_action not in ('complete_export','retry_closure') then raise exception using errcode = '22023', message = 'invalid_decision'; end if;
  if new_action = 'complete_export' then
    update la_private.account_requests set status = 'completed', completed_at = now()
      where id = request_ref and kind = 'export' and status <> 'completed';
  else
    update la_private.account_requests set status = 'queued', attempts = 0, run_after = now(), last_error = null
      where id = request_ref and kind = 'closure' and status = 'needs_attention';
  end if;
  if not found then return false; end if;
  insert into la_private.account_support_audit (request_id, owner_subject, action, reason)
    values (request_ref, studio_subject, new_action, btrim(explanation));
  return true;
end;
$$;
revoke all on function la_private.la_resolve_account_request(text,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_resolve_account_request(text,uuid,text,text) to service_role;

create function public.la_claim_closure_jobs(max_items integer) returns jsonb language sql security invoker set search_path = '' as $$
  select la_private.la_claim_closure_jobs(max_items);
$$;
create function public.la_finish_closure_job(operation uuid, lease uuid, outcome text) returns boolean language sql security invoker set search_path = '' as $$
  select la_private.la_finish_closure_job(operation, lease, outcome);
$$;
create function public.la_claim_review_notifications(max_items integer) returns jsonb language sql security invoker set search_path = '' as $$
  select la_private.la_claim_review_notifications(max_items);
$$;
create function public.la_finish_review_notification(operation uuid, lease uuid, outcome text) returns boolean language sql security invoker set search_path = '' as $$
  select la_private.la_finish_review_notification(operation, lease, outcome);
$$;
create function public.la_open_account_export(studio_subject text, request_ref uuid) returns jsonb language sql security invoker set search_path = '' as $$
  select la_private.la_open_account_export(studio_subject, request_ref);
$$;
create function public.la_resolve_account_request(studio_subject text, request_ref uuid, new_action text, explanation text)
returns boolean language sql security invoker set search_path = '' as $$
  select la_private.la_resolve_account_request(studio_subject, request_ref, new_action, explanation);
$$;

revoke all on function public.la_claim_closure_jobs(integer), public.la_finish_closure_job(uuid,uuid,text),
  public.la_claim_review_notifications(integer), public.la_finish_review_notification(uuid,uuid,text),
  public.la_open_account_export(text,uuid), public.la_resolve_account_request(text,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function public.la_claim_closure_jobs(integer), public.la_finish_closure_job(uuid,uuid,text),
  public.la_claim_review_notifications(integer), public.la_finish_review_notification(uuid,uuid,text),
  public.la_open_account_export(text,uuid), public.la_resolve_account_request(text,uuid,text,text) to service_role;

commit;
