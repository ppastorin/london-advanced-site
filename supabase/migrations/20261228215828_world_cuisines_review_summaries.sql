begin;

-- Keep the same approved-revision projection for the directory and review details.
create view la_private.world_review_summaries with (security_invoker = true) as
select venue_id, count(*) as count,
  round(avg((overall + location + variety + quality + value) / 5.0), 1) as average
from la_private.published_world_reviews
group by venue_id;
revoke all on la_private.world_review_summaries from public, anon, authenticated, service_role;

-- Public readers may see only the aggregate, without direct access to private views.
create function la_private.la_public_world_review_summaries() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(venue_id, jsonb_build_object('count', count, 'average', average)), '{}'::jsonb)
  from la_private.world_review_summaries;
$$;
revoke all on function la_private.la_public_world_review_summaries() from public, anon, authenticated, service_role;
grant execute on function la_private.la_public_world_review_summaries() to anon, authenticated;

create function public.la_public_world_review_summaries() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select la_private.la_public_world_review_summaries();
$$;
revoke all on function public.la_public_world_review_summaries() from public, anon, authenticated, service_role;
grant execute on function public.la_public_world_review_summaries() to anon, authenticated;

create or replace function la_private.la_public_venue_reviews(branch text, page_size integer default 20, page_start integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  with page as (
    select id, revision_id, approved_at, body, visit_month, overall, location, variety, quality, value, byline
    from la_private.published_world_reviews
    where venue_id = branch
    order by approved_at desc, id
    limit greatest(1, least(page_size, 50)) offset greatest(0, least(page_start, 10000))
  ), summary as (
    select count, average from la_private.world_review_summaries where venue_id = branch
  )
  select jsonb_build_object(
    'count', coalesce((select count from summary), 0),
    'average', (select average from summary),
    'reviews', (select coalesce(jsonb_agg(to_jsonb(page) order by approved_at desc, id), '[]'::jsonb) from page)
  );
$$;

commit;
