begin;

alter table la_private.review_revisions add column author_byline text;
update la_private.review_revisions v set author_byline = p.first_name || ' ' || left(p.last_name, 1) || '.'
from la_private.reviews r join la_private.member_profiles p on p.member_id = r.member_id where r.id = v.review_id;
alter table la_private.review_revisions alter column author_byline set not null;

create function la_private.capture_world_review_byline() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  select p.first_name || ' ' || left(p.last_name, 1) || '.' into new.author_byline
  from la_private.reviews r join la_private.member_profiles p on p.member_id = r.member_id where r.id = new.review_id;
  return new;
end;
$$;
revoke all on function la_private.capture_world_review_byline() from public, anon, authenticated, service_role;
create trigger capture_world_review_byline before insert on la_private.review_revisions
for each row execute function la_private.capture_world_review_byline();

create or replace view la_private.published_world_reviews with (security_invoker = true) as
select r.id, r.venue_id, r.approved_at, v.id as revision_id, v.body,
  v.overall, v.location, v.variety, v.quality, v.value, v.visit_month, v.author_byline as byline
from la_private.reviews r
join la_private.review_revisions v on v.id = r.approved_revision_id and v.review_id = r.id
join la_private.member_profiles p on p.member_id = r.member_id and p.state <> 'closing';

create or replace function la_private.la_world_studio_queue(studio_subject text, category text, page_size integer, page_start integer)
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
          v.author_byline as byline, v.created_at as submitted_at,
          v.body, v.visit_month, v.overall, v.location, v.variety, v.quality, v.value,
          exists (select from la_private.review_revisions other where other.review_id <> v.review_id
            and other.created_at > now() - interval '30 days' and lower(other.body) = lower(v.body)) as duplicate_text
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
commit;
