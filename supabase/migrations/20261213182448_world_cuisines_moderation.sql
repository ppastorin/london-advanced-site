begin;

alter table la_private.moderation_decisions add column appeal_id uuid references la_private.review_appeals(id) on delete set null;
alter table la_private.moderation_decisions drop constraint moderation_decisions_action_check;
alter table la_private.moderation_decisions add check (action in ('approve', 'return', 'reject', 'remove', 'report', 'appeal', 'appeal_restore', 'suspend', 'reactivate', 'intake', 'intake_open', 'intake_pause'));
create index world_moderation_appeal on la_private.moderation_decisions (appeal_id);

create table la_private.report_limits (
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  bucket timestamptz not null,
  hits integer not null check (hits between 1 and 5),
  primary key (fingerprint, bucket)
);
alter table la_private.report_limits enable row level security;
revoke all on la_private.report_limits from public, anon, authenticated, service_role;

create function la_private.la_report_world_review(
  operation uuid, target uuid, revision uuid, reason_category text, description text, contact_email text, network_key text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  prior la_private.review_reports;
  recorded_hits integer;
begin
  if operation is null or target is null or revision is null or description is null or
    char_length(btrim(description)) not between 10 and 1500 or contact_email is not null and char_length(contact_email) > 254 or
    reason_category is null or reason_category not in ('fake_or_incentivised','conflict','personal_information','harassment','dispute','other') or
    network_key is null or network_key !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'invalid_report';
  end if;
  select * into prior from la_private.review_reports where id = operation;
  if prior.id is not null then
    if (prior.review_id, prior.revision_id, prior.category, prior.details, prior.reply_email) is distinct from
       (target, revision, reason_category, btrim(description), contact_email) then
      raise exception using errcode = '22023', message = 'operation_conflict';
    end if;
    return prior.id;
  end if;
  perform 1 from la_private.reviews where id = target and approved_revision_id = revision for share;
  if not found then raise exception using errcode = '22023', message = 'review_unavailable'; end if;
  insert into la_private.report_limits (fingerprint, bucket, hits) values (network_key, date_trunc('hour', now()), 1)
    on conflict (fingerprint, bucket) do update set hits = la_private.report_limits.hits + 1
    where la_private.report_limits.hits < 5 returning hits into recorded_hits;
  if recorded_hits is null then raise exception using errcode = 'P0001', message = 'report_rate_limit'; end if;
  insert into la_private.review_reports (id, review_id, revision_id, category, details, reply_email)
    values (operation, target, revision, reason_category, btrim(description), contact_email);
  return operation;
end;
$$;
revoke all on function la_private.la_report_world_review(uuid,uuid,uuid,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_report_world_review(uuid,uuid,uuid,text,text,text,text) to service_role;

create function la_private.la_appeal_world_review(branch text, expected_revision uuid, appeal_text text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  subject uuid := la_private.verified_member();
  review la_private.reviews;
  appeal_id uuid;
begin
  perform 1 from la_private.member_profiles where member_id = subject and state <> 'closing' for update;
  if not found then raise exception using errcode = '42501', message = 'account_unavailable'; end if;
  if appeal_text is null or char_length(btrim(appeal_text)) not between 20 and 1500 or expected_revision is null then
    raise exception using errcode = '22023', message = 'invalid_appeal';
  end if;
  select * into review from la_private.reviews where member_id = subject and venue_id = branch for update;
  if review.id is null or review.latest_revision_id is distinct from expected_revision or
     review.state not in ('returned', 'rejected', 'removed') then
    raise exception using errcode = '40001', message = 'review_changed';
  end if;
  insert into la_private.review_appeals (review_id, revision_id, details) values (review.id, expected_revision, btrim(appeal_text))
    on conflict (review_id, revision_id) do nothing returning id into appeal_id;
  if appeal_id is not null then return appeal_id; end if;
  select id into appeal_id from la_private.review_appeals
    where review_id = review.id and revision_id = expected_revision and details = btrim(appeal_text);
  if appeal_id is null then raise exception using errcode = '22023', message = 'appeal_exists'; end if;
  return appeal_id;
end;
$$;
revoke all on function la_private.la_appeal_world_review(text,uuid,text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_appeal_world_review(text,uuid,text) to authenticated;

create function la_private.la_world_studio_queue(studio_subject text, category text, page_size integer, page_start integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := greatest(1, least(50, page_size));
  skipped integer := greatest(0, least(10000, page_start));
  entries jsonb;
  is_open boolean;
begin
  perform la_private.require_world_owner(studio_subject);
  select intake_open into is_open from la_private.release_settings;
  case category
    when 'reviews' then
      select jsonb_agg(to_jsonb(work) order by work.submitted_at, work.id) into entries from (
        select r.id, r.venue_id, r.latest_revision_id as revision_id, r.approved_revision_id, r.state,
          p.first_name || ' ' || left(p.last_name,1) || '.' as byline, v.created_at as submitted_at,
          v.body, v.visit_month, v.overall, v.location, v.variety, v.quality, v.value
        from la_private.reviews r join la_private.review_revisions v on v.id = r.latest_revision_id
        join la_private.member_profiles p on p.member_id = r.member_id and p.state <> 'closing'
        where r.state = 'pending' order by v.created_at, r.id limit n offset skipped
      ) work;
    when 'published' then
      select jsonb_agg(to_jsonb(work) order by work.approved_at desc, work.id) into entries from (
        select * from la_private.published_world_reviews order by approved_at desc, id limit n offset skipped
      ) work;
    when 'history' then
      select jsonb_agg(to_jsonb(work) order by work.created_at desc, work.id) into entries from (
        select a.id, a.action, a.reason, a.created_at, r.venue_id
        from la_private.moderation_decisions a left join la_private.reviews r on r.id = a.review_id
        order by a.created_at desc, a.id limit n offset skipped
      ) work;
    when 'reports' then
      select jsonb_agg(to_jsonb(work) order by work.priority, work.created_at, work.id) into entries from (
        select q.id, q.review_id, q.revision_id, q.category, q.details, q.reply_email, q.state, q.created_at,
          r.venue_id, r.approved_revision_id, v.body as reported_text,
          case when q.category in ('harassment','personal_information') then 0 else 1 end as priority
        from la_private.review_reports q left join la_private.reviews r on r.id = q.review_id
        left join la_private.review_revisions v on v.id = q.revision_id
        where q.state <> 'resolved'
        order by priority, q.created_at, q.id
        limit n offset skipped
      ) work;
    when 'appeals' then
      select jsonb_agg(to_jsonb(work) order by work.created_at, work.id) into entries from (
        select a.id, a.review_id, a.revision_id, a.details, a.state, a.created_at, r.venue_id, v.body
        from la_private.review_appeals a join la_private.reviews r on r.id = a.review_id
        join la_private.review_revisions v on v.id = a.revision_id
        where a.state = 'new' order by a.created_at, a.id limit n offset skipped
      ) work;
    when 'accounts' then
      select jsonb_agg(to_jsonb(work) order by work.created_at desc, work.id) into entries from (
        select u.id, u.email, u.email_confirmed_at is not null as verified, u.created_at,
          p.first_name, p.last_name, p.state
        from auth.users u left join la_private.member_profiles p on p.member_id = u.id
        order by u.created_at desc, u.id limit n offset skipped
      ) work;
    when 'requests' then
      select jsonb_agg(to_jsonb(work) order by work.created_at, work.id) into entries from (
        select a.id, a.member_id, a.kind, a.status, a.attempts, a.created_at
        from la_private.account_requests a where status <> 'completed'
        order by a.created_at, a.id limit n offset skipped
      ) work;
    else
      raise exception using errcode = '22023', message = 'invalid_queue';
  end case;
  return jsonb_build_object('intakeOpen', is_open, 'items', coalesce(entries, '[]'::jsonb));
end;
$$;
revoke all on function la_private.la_world_studio_queue(text,text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function la_private.la_world_studio_queue(text,text,integer,integer) to service_role;

create function la_private.la_world_studio_action(
  studio_subject text, operation uuid, target uuid, action_kind text, expected text, explanation text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  prior la_private.moderation_decisions;
  report_ref uuid;
  appeal_ref uuid;
  review_ref uuid;
  revision_ref uuid;
  member_ref uuid;
  action_name text;
  member_before text;
  current_intake boolean;
begin
  select intake_open into current_intake from la_private.release_settings for update;
  perform la_private.require_world_owner(studio_subject);
  if operation is null or expected is null or explanation is null or char_length(btrim(explanation)) not between 1 and 1000 or
    action_kind is null or action_kind not in ('report_resolve','appeal_resolve','appeal_restore','account_suspend','account_reactivate','intake_open','intake_pause') then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  action_name := case action_kind when 'account_suspend' then 'suspend' when 'account_reactivate' then 'reactivate' when 'appeal_restore' then 'appeal_restore'
    when 'intake_open' then 'intake_open' when 'intake_pause' then 'intake_pause'
    else split_part(action_kind, '_', 1) end;
  select * into prior from la_private.moderation_decisions where id = operation;
  if prior.id is not null then
    if (prior.action, coalesce(prior.report_id, prior.appeal_id, prior.member_id), prior.reason) is distinct from
       (action_name, target, btrim(explanation)) then
      raise exception using errcode = '22023', message = 'operation_conflict';
    end if;
    return jsonb_build_object('decisionId', prior.id);
  end if;
  case action_kind
    when 'report_resolve' then
      update la_private.review_reports set state = 'resolved', resolved_at = now()
        where id = target and state = expected and state <> 'resolved' returning id, review_id, revision_id into report_ref, review_ref, revision_ref;
      if not found then raise exception using errcode = '40001', message = 'report_changed'; end if;
    when 'appeal_restore' then
      select a.review_id, a.revision_id, r.member_id into review_ref, revision_ref, member_ref
        from la_private.review_appeals a join la_private.reviews r on r.id = a.review_id where a.id = target;
      perform 1 from la_private.member_profiles where member_id = member_ref and state = 'active' for update;
      if not found then raise exception using errcode = '42501', message = 'contribution_unavailable'; end if;
      update la_private.reviews set state = 'approved', approved_revision_id = revision_ref, approved_at = now(), updated_at = now()
        where id = review_ref and latest_revision_id = revision_ref and state in ('returned', 'rejected', 'removed');
      if not found then raise exception using errcode = '40001', message = 'review_changed'; end if;
      update la_private.review_appeals set state = 'resolved'
        where id = target and state = expected and state = 'new' returning id into appeal_ref;
      if not found then raise exception using errcode = '40001', message = 'appeal_changed'; end if;
    when 'appeal_resolve' then
      update la_private.review_appeals set state = 'resolved'
        where id = target and state = expected and state = 'new' returning id, review_id, revision_id into appeal_ref, review_ref, revision_ref;
      if not found then raise exception using errcode = '40001', message = 'appeal_changed'; end if;
      select member_id into member_ref from la_private.reviews where id = review_ref;
    when 'account_suspend', 'account_reactivate' then
      member_before := case action_kind when 'account_suspend' then 'active' else 'suspended' end;
      update la_private.member_profiles set state = case action_kind when 'account_suspend' then 'suspended' else 'active' end,
        updated_at = now() where member_id = target and state = expected and state = member_before returning member_id into member_ref;
      if not found then raise exception using errcode = '40001', message = 'account_changed'; end if;
    when 'intake_open', 'intake_pause' then
      if target is not null or current_intake::text <> expected then
        raise exception using errcode = '40001', message = 'intake_changed';
      end if;
      update la_private.release_settings set intake_open = (action_kind = 'intake_open');
  end case;
  insert into la_private.moderation_decisions (id, owner_subject, action, review_id, revision_id, member_id, report_id, appeal_id, reason)
    values (operation, studio_subject, action_name, review_ref, revision_ref, member_ref, report_ref, appeal_ref, btrim(explanation));
  if member_ref is not null then
    insert into la_private.notification_jobs (decision_id, member_id, kind)
      values (operation, member_ref, case when action_kind in ('appeal_resolve', 'appeal_restore') then 'appeal_decision' else 'account_status' end);
  end if;
  return jsonb_build_object('decisionId', operation);
end;
$$;
revoke all on function la_private.la_world_studio_action(text,uuid,uuid,text,text,text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_world_studio_action(text,uuid,uuid,text,text,text) to service_role;

create function public.la_report_world_review(operation uuid, target uuid, revision uuid, reason_category text, description text, contact_email text, network_key text)
returns uuid language sql security invoker set search_path = '' as $$
  select la_private.la_report_world_review(operation, target, revision, reason_category, description, contact_email, network_key);
$$;
revoke all on function public.la_report_world_review(uuid,uuid,uuid,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.la_report_world_review(uuid,uuid,uuid,text,text,text,text) to service_role;

create function public.la_appeal_world_review(branch text, expected_revision uuid, appeal_text text) returns uuid
language sql security invoker set search_path = '' as $$
  select la_private.la_appeal_world_review(branch, expected_revision, appeal_text);
$$;
revoke all on function public.la_appeal_world_review(text,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.la_appeal_world_review(text,uuid,text) to authenticated;

create function public.la_world_studio_queue(studio_subject text, category text, page_size integer default 25, page_start integer default 0)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select la_private.la_world_studio_queue(studio_subject, category, page_size, page_start);
$$;
revoke all on function public.la_world_studio_queue(text,text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function public.la_world_studio_queue(text,text,integer,integer) to service_role;

create function public.la_world_studio_action(studio_subject text, operation uuid, target uuid, action_kind text, expected text, explanation text)
returns jsonb language sql security invoker set search_path = '' as $$
  select la_private.la_world_studio_action(studio_subject, operation, target, action_kind, expected, explanation);
$$;
revoke all on function public.la_world_studio_action(text,uuid,uuid,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.la_world_studio_action(text,uuid,uuid,text,text,text) to service_role;

commit;
