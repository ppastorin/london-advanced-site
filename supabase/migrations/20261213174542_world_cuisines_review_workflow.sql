begin;

create view la_private.published_world_reviews with (security_invoker = true) as
select r.id, r.venue_id, r.approved_at, v.id as revision_id, v.body,
  v.overall, v.location, v.variety, v.quality, v.value, v.visit_month,
  p.first_name || ' ' || left(p.last_name, 1) || '.' as byline
from la_private.reviews r
join la_private.review_revisions v on v.id = r.approved_revision_id and v.review_id = r.id
join la_private.member_profiles p on p.member_id = r.member_id and p.state <> 'closing';
revoke all on la_private.published_world_reviews from public, anon, authenticated, service_role;

create function la_private.la_public_venue_reviews(branch text, page_size integer default 20, page_start integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  with visible as (
    select * from la_private.published_world_reviews p where p.venue_id = branch
  ), page as (
    select id, revision_id, approved_at, body, visit_month, overall, location, variety, quality, value, byline
    from visible order by approved_at desc, id
    limit greatest(1, least(page_size, 50)) offset greatest(0, least(page_start, 10000))
  )
  select jsonb_build_object(
    'count', (select count(*) from visible),
    'average', (select round(avg(overall), 1) from visible),
    'reviews', (select coalesce(jsonb_agg(to_jsonb(page) order by approved_at desc, id), '[]'::jsonb) from page)
  );
$$;
revoke all on function la_private.la_public_venue_reviews(text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function la_private.la_public_venue_reviews(text, integer, integer) to anon, authenticated;

create function la_private.la_my_world_reviews(branch text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'venueId', r.venue_id, 'state', r.state, 'updatedAt', r.updated_at,
    'approvedRevision', r.approved_revision_id, 'latest',
      case when v.id is not null then jsonb_build_object(
        'id', v.id, 'body', v.body, 'visitMonth', v.visit_month, 'overall', v.overall,
        'location', v.location, 'variety', v.variety, 'quality', v.quality, 'value', v.value
      ) end,
    'decision', decision.body
  ) order by r.updated_at desc, r.id), '[]'::jsonb)
  from la_private.reviews r
  join la_private.member_profiles p on p.member_id = r.member_id and p.state <> 'closing'
  left join la_private.review_revisions v on v.id = r.latest_revision_id
  left join lateral (
    select jsonb_build_object('action', a.action, 'reason', a.reason, 'createdAt', a.created_at) as body
    from la_private.moderation_decisions a
    where a.review_id = r.id and a.revision_id = r.latest_revision_id
      and a.action in ('return', 'reject', 'remove')
    order by a.created_at desc, a.id desc limit 1
  ) decision on true
  where r.member_id = (select la_private.verified_member()) and (branch is null or r.venue_id = branch);
$$;
revoke all on function la_private.la_my_world_reviews(text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_my_world_reviews(text) to authenticated;

create function la_private.la_submit_world_review(
  branch text, operation uuid, previous_revision uuid, review_text text, visit_date date,
  overall_score smallint, location_score smallint, variety_score smallint, quality_score smallint,
  value_score smallint, first_hand boolean, conflict_free boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  subject uuid := la_private.verified_member();
  review la_private.reviews;
  existing la_private.review_revisions;
  member_state text;
  release la_private.release_settings;
begin
  select * into release from la_private.release_settings for share;
  if subject is null then
    raise exception using errcode = '42501', message = 'verification_required';
  end if;
  select state into member_state from la_private.member_profiles where member_id = subject for update;
  if member_state is distinct from 'active' then
    raise exception using errcode = '42501', message = 'contribution_unavailable';
  end if;
  select * into review from la_private.reviews r where r.member_id = subject and r.venue_id = branch for update;
  select * into existing from la_private.review_revisions where id = operation;
  if existing.id is not null then
    if existing.review_id is distinct from review.id or
       (existing.body, existing.visit_month, existing.overall, existing.location, existing.variety, existing.quality,
        existing.value, existing.firsthand, existing.no_conflict) is distinct from
       (btrim(review_text), visit_date, overall_score, location_score, variety_score, quality_score,
        value_score, first_hand, conflict_free) then
      raise exception using errcode = '22023', message = 'operation_conflict';
    end if;
    return la_private.la_my_world_reviews(branch)->0;
  end if;
  if not release.intake_open then
    raise exception using errcode = '42501', message = 'intake_paused';
  end if;
  if not exists (select from la_private.terms_acceptance where member_id = subject and version = release.terms_version) then
    raise exception using errcode = '42501', message = 'terms_required';
  end if;
  if not exists (select from la_private.venue_branches where id = branch and active) then
    raise exception using errcode = '22023', message = 'venue_unavailable';
  end if;
  if review.latest_revision_id is distinct from previous_revision then
    raise exception using errcode = '40001', message = 'review_changed';
  end if;
  if operation is null or visit_date is null or visit_date > current_date then
    raise exception using errcode = '22023', message = 'invalid_review';
  end if;
  if (select count(*) from la_private.review_revisions v
      join la_private.reviews r on r.id = v.review_id where r.member_id = subject
      and v.created_at >= now() - interval '1 hour') >= 6 then
    raise exception using errcode = 'P0001', message = 'review_rate_limit';
  end if;
  if review.id is null then
    insert into la_private.reviews (member_id, venue_id) values (subject, branch) returning * into review;
  end if;
  insert into la_private.review_revisions (id, review_id, body, visit_month, overall, location, variety, quality, value, firsthand, no_conflict)
    values (operation, review.id, btrim(review_text), visit_date, overall_score, location_score, variety_score, quality_score, value_score, first_hand, conflict_free);
  update la_private.reviews set latest_revision_id = operation, state = 'pending', updated_at = now() where id = review.id;
  return la_private.la_my_world_reviews(branch)->0;
end;
$$;
revoke all on function la_private.la_submit_world_review(text, uuid, uuid, text, date, smallint, smallint, smallint, smallint, smallint, boolean, boolean)
  from public, anon, authenticated, service_role;
grant execute on function la_private.la_submit_world_review(text, uuid, uuid, text, date, smallint, smallint, smallint, smallint, smallint, boolean, boolean)
  to authenticated;

create function la_private.la_withdraw_world_review(branch text, expected_revision uuid, part text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  subject uuid := la_private.verified_member();
  review la_private.reviews;
begin
  perform 1 from la_private.member_profiles where member_id = subject and state <> 'closing' for update;
  if not found then raise exception using errcode = '42501', message = 'account_unavailable'; end if;
  if part is null or part not in ('draft', 'all') then
    raise exception using errcode = '22023', message = 'invalid_withdrawal';
  end if;
  select * into review from la_private.reviews where member_id = subject and venue_id = branch for update;
  if review.id is null or review.state = 'withdrawn' then return la_private.la_my_world_reviews(branch)->0; end if;
  if part = 'draft' and (review.state = 'approved' and review.latest_revision_id is distinct from expected_revision) then
    return la_private.la_my_world_reviews(branch)->0;
  end if;
  if review.latest_revision_id is distinct from expected_revision or (part = 'draft' and review.state <> 'pending') then
    raise exception using errcode = '40001', message = 'review_changed';
  end if;
  if part = 'draft' and review.approved_revision_id is not null then
    update la_private.reviews set state = 'approved', latest_revision_id = approved_revision_id, updated_at = now() where id = review.id;
  else
    update la_private.reviews set state = 'withdrawn', approved_revision_id = null, approved_at = null, updated_at = now() where id = review.id;
  end if;
  return la_private.la_my_world_reviews(branch)->0;
end;
$$;
revoke all on function la_private.la_withdraw_world_review(text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_withdraw_world_review(text, uuid, text) to authenticated;

create function la_private.require_world_owner(subject text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if subject is null or not exists (select from la_private.release_settings where owner_subject = subject) then
    raise exception using errcode = '42501', message = 'owner_required';
  end if;
end;
$$;
revoke all on function la_private.require_world_owner(text) from public, anon, authenticated, service_role;

create function la_private.la_decide_world_review(
  studio_subject text, operation uuid, target uuid, expected_revision uuid, decision text, explanation text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  prior la_private.moderation_decisions;
  review la_private.reviews;
  member_state text;
  member uuid;
  new_state text;
begin
  perform 1 from la_private.release_settings for share;
  perform la_private.require_world_owner(studio_subject);
  if operation is null or expected_revision is null or decision is null or decision not in ('approve', 'return', 'reject', 'remove')
    or char_length(btrim(coalesce(explanation, ''))) not between 1 and 1000 then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  select r.member_id into member from la_private.reviews r where r.id = target;
  select state into member_state from la_private.member_profiles where member_id = member for update;
  select * into review from la_private.reviews where id = target for update;
  select * into prior from la_private.moderation_decisions where id = operation;
  if prior.id is not null then
    if (prior.review_id, prior.revision_id, prior.action, prior.reason) is distinct from
       (target, expected_revision, decision, btrim(explanation)) then
      raise exception using errcode = '22023', message = 'operation_conflict';
    end if;
    return jsonb_build_object('decisionId', prior.id);
  end if;
  if review.id is null or member_state = 'closing' then
    raise exception using errcode = '22023', message = 'review_unavailable';
  end if;
  if decision = 'remove' then
    if review.approved_revision_id is distinct from expected_revision then
      raise exception using errcode = '40001', message = 'review_changed';
    end if;
    new_state := case when review.state = 'pending' then 'pending' else 'removed' end;
    update la_private.reviews set state = new_state, approved_revision_id = null, approved_at = null, updated_at = now() where id = target;
  else
    if review.state <> 'pending' or review.latest_revision_id is distinct from expected_revision then
      raise exception using errcode = '40001', message = 'review_changed';
    end if;
    if decision = 'approve' and member_state <> 'active' then
      raise exception using errcode = '42501', message = 'contribution_unavailable';
    end if;
    new_state := case decision when 'approve' then 'approved' when 'return' then 'returned' else 'rejected' end;
    update la_private.reviews set state = new_state, updated_at = now(),
      approved_revision_id = case when decision = 'approve' then expected_revision else approved_revision_id end,
      approved_at = case when decision = 'approve' then now() else approved_at end where id = target;
  end if;
  insert into la_private.moderation_decisions (id, owner_subject, action, review_id, revision_id, member_id, reason)
    values (operation, studio_subject, decision, target, expected_revision, member, btrim(explanation));
  insert into la_private.notification_jobs (decision_id, member_id, kind) values (operation, member, 'review_decision');
  return jsonb_build_object('decisionId', operation);
end;
$$;
revoke all on function la_private.la_decide_world_review(text, uuid, uuid, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_decide_world_review(text, uuid, uuid, uuid, text, text) to service_role;

create function la_private.la_request_member_data(subject uuid, operation uuid, request_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  member_state text;
  request_id uuid;
begin
  if not exists (select from auth.users where id = subject and email_confirmed_at is not null) then
    raise exception using errcode = '42501', message = 'verification_required';
  end if;
  select state into member_state from la_private.member_profiles where member_id = subject for update;
  if member_state is null then raise exception using errcode = '42501', message = 'profile_required'; end if;
  if operation is null or request_kind is null or request_kind not in ('closure', 'export') then
    raise exception using errcode = '22023', message = 'invalid_account_request';
  end if;
  select id into request_id from la_private.account_requests
    where member_id = subject and kind = request_kind and (id = operation or status <> 'completed')
    order by created_at desc limit 1;
  if request_id is not null then return request_id; end if;
  if member_state = 'closing' then raise exception using errcode = '42501', message = 'account_closing'; end if;
  if request_kind = 'closure' then
    update la_private.member_profiles set state = 'closing', updated_at = now() where member_id = subject;
    update la_private.reviews set state = 'withdrawn', approved_revision_id = null, approved_at = null, updated_at = now()
      where member_id = subject;
  end if;
  insert into la_private.account_requests (id, member_id, kind) values (operation, subject, request_kind);
  return operation;
end;
$$;
revoke all on function la_private.la_request_member_data(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_request_member_data(uuid, uuid, text) to service_role;
-- Sensitive account actions call this through a separately protected Worker after recent reauthentication.
-- A member token receives no direct grant for initiating a closure.

create function public.la_public_venue_reviews(branch text, page_size integer default 20, page_start integer default 0) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select la_private.la_public_venue_reviews(branch, page_size, page_start);
$$;
revoke all on function public.la_public_venue_reviews(text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.la_public_venue_reviews(text, integer, integer) to anon, authenticated;

create function public.la_my_world_reviews(branch text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select la_private.la_my_world_reviews(branch);
$$;
revoke all on function public.la_my_world_reviews(text) from public, anon, authenticated, service_role;
grant execute on function public.la_my_world_reviews(text) to authenticated;

create function public.la_submit_world_review(branch text, operation uuid, previous_revision uuid, review_text text, visit_date date, overall_score smallint, location_score smallint, variety_score smallint, quality_score smallint, value_score smallint, first_hand boolean, conflict_free boolean) returns jsonb
language sql security invoker set search_path = '' as $$
  select la_private.la_submit_world_review(branch, operation, previous_revision, review_text, visit_date, overall_score, location_score, variety_score, quality_score, value_score, first_hand, conflict_free);
$$;
revoke all on function public.la_submit_world_review(text, uuid, uuid, text, date, smallint, smallint, smallint, smallint, smallint, boolean, boolean) from public, anon, authenticated, service_role;
grant execute on function public.la_submit_world_review(text, uuid, uuid, text, date, smallint, smallint, smallint, smallint, smallint, boolean, boolean) to authenticated;

create function public.la_withdraw_world_review(branch text, expected_revision uuid, part text) returns jsonb
language sql security invoker set search_path = '' as $$
  select la_private.la_withdraw_world_review(branch, expected_revision, part);
$$;
revoke all on function public.la_withdraw_world_review(text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.la_withdraw_world_review(text, uuid, text) to authenticated;

create function public.la_decide_world_review(studio_subject text, operation uuid, target uuid, expected_revision uuid, decision text, explanation text) returns jsonb
language sql security invoker set search_path = '' as $$
  select la_private.la_decide_world_review(studio_subject, operation, target, expected_revision, decision, explanation);
$$;
revoke all on function public.la_decide_world_review(text, uuid, uuid, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.la_decide_world_review(text, uuid, uuid, uuid, text, text) to service_role;

create function public.la_request_member_data(subject uuid, operation uuid, request_kind text) returns uuid
language sql security invoker set search_path = '' as $$
  select la_private.la_request_member_data(subject, operation, request_kind);
$$;
revoke all on function public.la_request_member_data(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.la_request_member_data(uuid, uuid, text) to service_role;

commit;
