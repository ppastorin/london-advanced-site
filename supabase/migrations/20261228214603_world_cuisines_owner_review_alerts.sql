begin;

-- A private outbox records each newly pending revision, independently of email availability.
create table la_private.owner_review_alerts (
  revision_id uuid primary key references la_private.review_revisions(id) on delete cascade,
  created_at timestamptz not null default now(),
  run_after timestamptz not null default now(),
  attempts integer not null default 0,
  lease_id uuid,
  sent_at timestamptz,
  cancelled_at timestamptz,
  last_error text
);
alter table la_private.owner_review_alerts enable row level security;
revoke all on la_private.owner_review_alerts from public, anon, authenticated, service_role;
create index owner_review_alerts_due on la_private.owner_review_alerts (run_after, revision_id)
  where sent_at is null and cancelled_at is null;

create function la_private.queue_owner_review_alert() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.state = 'pending' and new.latest_revision_id is not null then
    if tg_op = 'INSERT' or old.latest_revision_id is distinct from new.latest_revision_id
      or old.state is distinct from new.state then
      insert into la_private.owner_review_alerts (revision_id)
        values (new.latest_revision_id) on conflict do nothing;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function la_private.queue_owner_review_alert() from public, anon, authenticated, service_role;
create trigger queue_owner_review_alert
  after insert or update of state, latest_revision_id on la_private.reviews
  for each row execute function la_private.queue_owner_review_alert();

-- Include only reviews that are still awaiting moderation at activation.
insert into la_private.owner_review_alerts (revision_id)
  select latest_revision_id from la_private.reviews where state = 'pending'
  on conflict do nothing;

create function la_private.la_claim_owner_review_alerts(max_items integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  -- Cancel obsolete revisions without mailing the contents or reviewer details.
  update la_private.owner_review_alerts a set cancelled_at = now(), lease_id = null
    where a.sent_at is null and a.cancelled_at is null and a.run_after <= now()
      and not exists (
        select from la_private.reviews r where r.latest_revision_id = a.revision_id and r.state = 'pending'
      );
  with candidates as (
    select a.revision_id from la_private.owner_review_alerts a
    join la_private.reviews r on r.latest_revision_id = a.revision_id and r.state = 'pending'
    where a.sent_at is null and a.cancelled_at is null and a.run_after <= now()
    order by a.run_after, a.revision_id limit greatest(1, least(coalesce(max_items, 1), 5))
    for update of a skip locked
  ), leased as (
    update la_private.owner_review_alerts a set lease_id = gen_random_uuid(),
      attempts = least(a.attempts + 1, 100000), run_after = now() + interval '10 minutes'
    from candidates c where a.revision_id = c.revision_id
    returning a.revision_id, a.lease_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('revision_id', l.revision_id, 'lease_id', l.lease_id, 'venue_id', r.venue_id)), '[]'::jsonb)
    into result from leased l join la_private.reviews r on r.latest_revision_id = l.revision_id;
  return result;
end;
$$;

create function la_private.la_finish_owner_review_alert(operation uuid, lease uuid, outcome text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if outcome is null or outcome not in ('sent', 'delivery_retry') then
    raise exception using errcode = '22023', message = 'invalid_job_outcome';
  end if;
  update la_private.owner_review_alerts a set lease_id = null,
    sent_at = case when outcome = 'sent' then now() end,
    last_error = case when outcome = 'delivery_retry' then outcome end,
    run_after = now() + interval '5 minutes' * least(a.attempts, 12)
  where a.revision_id = operation and a.lease_id = lease and a.sent_at is null and a.cancelled_at is null;
  return found;
end;
$$;
revoke all on function la_private.la_claim_owner_review_alerts(integer), la_private.la_finish_owner_review_alert(uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_claim_owner_review_alerts(integer), la_private.la_finish_owner_review_alert(uuid,uuid,text) to service_role;

create function public.la_claim_owner_review_alerts(max_items integer) returns jsonb
language sql security invoker set search_path = '' as $$
  select la_private.la_claim_owner_review_alerts(max_items);
$$;
create function public.la_finish_owner_review_alert(operation uuid, lease uuid, outcome text) returns boolean
language sql security invoker set search_path = '' as $$
  select la_private.la_finish_owner_review_alert(operation, lease, outcome);
$$;
revoke all on function public.la_claim_owner_review_alerts(integer), public.la_finish_owner_review_alert(uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.la_claim_owner_review_alerts(integer), public.la_finish_owner_review_alert(uuid,uuid,text) to service_role;

commit;
