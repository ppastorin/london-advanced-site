begin;

create schema if not exists la_private;
revoke all on schema la_private from public, anon, authenticated, service_role;
grant usage on schema la_private to anon, authenticated, service_role;
alter default privileges in schema la_private revoke execute on functions from public, anon, authenticated, service_role;

create table la_private.release_settings (
  singleton boolean primary key default true check (singleton),
  terms_version text,
  intake_open boolean not null default false,
  owner_subject text
);
insert into la_private.release_settings default values;

create table la_private.member_profiles (
  member_id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 80 and first_name = btrim(first_name)),
  last_name text not null check (char_length(last_name) between 1 and 80 and last_name = btrim(last_name)),
  locale text not null check (locale in ('en', 'it')),
  state text not null default 'active' check (state in ('active', 'suspended', 'closing')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table la_private.terms_acceptance (
  member_id uuid not null references la_private.member_profiles(member_id) on delete cascade,
  version text not null,
  locale text not null check (locale in ('en', 'it')),
  accepted_at timestamptz not null default now(),
  primary key (member_id, version)
);

create table la_private.venue_branches (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  active boolean not null default true
);

create table la_private.reviews (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references la_private.member_profiles(member_id) on delete cascade,
  venue_id text not null references la_private.venue_branches(id),
  state text not null default 'withdrawn' check (state in ('pending', 'approved', 'returned', 'rejected', 'withdrawn', 'removed')),
  latest_revision_id uuid,
  approved_revision_id uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, venue_id),
  check ((approved_revision_id is null) = (approved_at is null)),
  check (state not in ('approved', 'pending') or latest_revision_id is not null),
  check (state <> 'approved' or (approved_revision_id is not null and approved_revision_id = latest_revision_id))
);

create table la_private.review_revisions (
  id uuid primary key,
  review_id uuid not null references la_private.reviews(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 20 and 1500),
  overall smallint not null check (overall between 1 and 5),
  location smallint not null check (location between 1 and 5),
  variety smallint not null check (variety between 1 and 5),
  quality smallint not null check (quality between 1 and 5),
  value smallint not null check (value between 1 and 5),
  visit_month date not null check (extract(day from visit_month) = 1),
  firsthand boolean not null check (firsthand),
  no_conflict boolean not null check (no_conflict),
  created_at timestamptz not null default now(),
  unique (review_id, id)
);

alter table la_private.reviews
  add constraint own_latest_revision foreign key (id, latest_revision_id)
    references la_private.review_revisions(review_id, id) deferrable initially deferred,
  add constraint own_approved_revision foreign key (id, approved_revision_id)
    references la_private.review_revisions(review_id, id) deferrable initially deferred;

create index reviews_public_venue on la_private.reviews (venue_id, approved_at desc, id)
  where approved_revision_id is not null;
create index world_reviews_branch on la_private.reviews (venue_id);
create index reviews_pending on la_private.reviews (updated_at, id) where state = 'pending';

create table la_private.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid references la_private.reviews(id) on delete set null,
  revision_id uuid references la_private.review_revisions(id) on delete set null,
  category text not null check (category in ('fake_or_incentivised', 'conflict', 'personal_information', 'harassment', 'dispute', 'other')),
  details text not null check (char_length(btrim(details)) between 10 and 1500),
  reply_email text check (char_length(reply_email) <= 254),
  state text not null default 'new' check (state in ('new', 'investigating', 'resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((state = 'resolved') = (resolved_at is not null))
);

create index world_review_reports_review on la_private.review_reports (review_id);
create index world_review_reports_revision on la_private.review_reports (revision_id);
create index world_review_report_queue on la_private.review_reports (created_at, id) where state <> 'resolved';

create table la_private.review_appeals (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references la_private.reviews(id) on delete cascade,
  revision_id uuid not null,
  details text not null check (char_length(btrim(details)) between 20 and 1500),
  state text not null default 'new' check (state in ('new', 'resolved')),
  created_at timestamptz not null default now(),
  unique (review_id, revision_id),
  foreign key (review_id, revision_id) references la_private.review_revisions(review_id, id) on delete cascade
);

create table la_private.moderation_decisions (
  id uuid primary key,
  owner_subject text not null,
  action text not null check (action in ('approve', 'return', 'reject', 'remove', 'report', 'appeal', 'suspend', 'reactivate', 'intake')),
  review_id uuid references la_private.reviews(id) on delete set null,
  revision_id uuid references la_private.review_revisions(id) on delete set null,
  member_id uuid references la_private.member_profiles(member_id) on delete set null,
  report_id uuid references la_private.review_reports(id) on delete set null,
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index world_moderation_review_revision on la_private.moderation_decisions (review_id, revision_id);
create index world_moderation_member on la_private.moderation_decisions (member_id);
create index world_moderation_revision on la_private.moderation_decisions (revision_id);
create index world_moderation_report on la_private.moderation_decisions (report_id);

create table la_private.account_requests (
  id uuid primary key,
  member_id uuid references la_private.member_profiles(member_id) on delete set null,
  kind text not null check (kind in ('export', 'closure')),
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'needs_attention')),
  attempts integer not null default 0 check (attempts >= 0),
  run_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index world_account_requests_member on la_private.account_requests (member_id);
create unique index one_active_account_request on la_private.account_requests (member_id, kind)
  where status <> 'completed';

create table la_private.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references la_private.moderation_decisions(id) on delete cascade,
  member_id uuid not null references la_private.member_profiles(member_id) on delete cascade,
  kind text not null check (kind in ('review_decision', 'appeal_decision', 'account_status')),
  attempts integer not null default 0 check (attempts >= 0),
  run_after timestamptz not null default now(),
  sent_at timestamptz,
  unique (decision_id, member_id, kind)
);

create index world_notifications_member on la_private.notification_jobs (member_id);
create index pending_world_notifications on la_private.notification_jobs (run_after, id) where sent_at is null;

-- Private tables are inaccessible directly through the Data API, including by an Auth user.
revoke all on all tables in schema la_private from public, anon, authenticated, service_role;
alter table la_private.release_settings enable row level security;
alter table la_private.member_profiles enable row level security;
alter table la_private.terms_acceptance enable row level security;
alter table la_private.venue_branches enable row level security;
alter table la_private.reviews enable row level security;
alter table la_private.review_revisions enable row level security;
alter table la_private.review_reports enable row level security;
alter table la_private.review_appeals enable row level security;
alter table la_private.moderation_decisions enable row level security;
alter table la_private.account_requests enable row level security;
alter table la_private.notification_jobs enable row level security;

create function la_private.verified_member() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u
  join auth.sessions s on s.user_id = u.id and s.id = ((select auth.jwt())->>'session_id')::uuid
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until <= now())
    and (s.not_after is null or s.not_after > now());
$$;
revoke all on function la_private.verified_member() from public, anon, authenticated, service_role;

create function la_private.la_member_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'firstName', p.first_name, 'lastName', p.last_name, 'locale', p.locale, 'state', p.state,
    'acceptedTerms', accepted.version, 'requiredTerms', release.terms_version
  )
  from auth.users u
  left join la_private.member_profiles p on p.member_id = u.id
  cross join la_private.release_settings release
  left join la_private.terms_acceptance accepted on accepted.member_id = u.id and accepted.version = release.terms_version
  where u.id = (select la_private.verified_member());
$$;
revoke all on function la_private.la_member_profile() from public, anon, authenticated, service_role;
grant execute on function la_private.la_member_profile() to authenticated;

create function la_private.la_save_member_profile(
  given_name text, family_name text, preferred_locale text, accepted_version text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  subject uuid := la_private.verified_member();
  active_terms text;
  profile_state text;
begin
  if subject is null then
    raise exception using errcode = '42501', message = 'verification_required';
  end if;
  if given_name is null or family_name is null or preferred_locale is null or
    char_length(btrim(given_name)) not between 1 and 80 or char_length(btrim(family_name)) not between 1 and 80 or
    preferred_locale not in ('en', 'it') then
    raise exception using errcode = '22023', message = 'invalid_profile';
  end if;
  select terms_version into active_terms from la_private.release_settings;
  if active_terms is null or (accepted_version is not null and accepted_version is distinct from active_terms) or
    (accepted_version is null and not exists (
      select from la_private.terms_acceptance a where a.member_id = subject and a.version = active_terms
    )) then
    raise exception using errcode = '22023', message = 'terms_required';
  end if;
  insert into la_private.member_profiles (member_id, first_name, last_name, locale)
    values (subject, btrim(given_name), btrim(family_name), preferred_locale)
    on conflict (member_id) do update set first_name = excluded.first_name, last_name = excluded.last_name,
      locale = excluded.locale, updated_at = now()
    where la_private.member_profiles.state <> 'closing'
    returning state into profile_state;
  if profile_state is null then
    raise exception using errcode = '42501', message = 'account_closing';
  end if;
  if accepted_version is not null then
    insert into la_private.terms_acceptance (member_id, version, locale)
      values (subject, accepted_version, preferred_locale) on conflict do nothing;
  end if;
  return la_private.la_member_profile();
end;
$$;
revoke all on function la_private.la_save_member_profile(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function la_private.la_save_member_profile(text, text, text, text) to authenticated;

create function la_private.la_sync_venues(active_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(active_ids) is null or cardinality(active_ids) = 0 or exists (
    select from unnest(active_ids) v(id) where v.id is null or v.id !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ) then
    raise exception using errcode = '22023', message = 'invalid_catalogue';
  end if;
  perform 1 from la_private.release_settings for update;
  insert into la_private.venue_branches (id) select distinct id from unnest(active_ids) v(id)
    on conflict (id) do update set active = true;
  update la_private.venue_branches set active = false where active and not (id = any(active_ids));
end;
$$;
revoke all on function la_private.la_sync_venues(text[]) from public, anon, authenticated, service_role;
grant execute on function la_private.la_sync_venues(text[]) to service_role;

create function public.la_member_profile() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select la_private.la_member_profile();
$$;
revoke all on function public.la_member_profile() from public, anon, authenticated, service_role;
grant execute on function public.la_member_profile() to authenticated;

create function public.la_save_member_profile(given_name text, family_name text, preferred_locale text, accepted_version text default null) returns jsonb
language sql security invoker set search_path = '' as $$
  select la_private.la_save_member_profile(given_name, family_name, preferred_locale, accepted_version);
$$;
revoke all on function public.la_save_member_profile(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.la_save_member_profile(text, text, text, text) to authenticated;

create function public.la_sync_venues(active_ids text[]) returns void
language sql security invoker set search_path = '' as $$
  select la_private.la_sync_venues(active_ids);
$$;
revoke all on function public.la_sync_venues(text[]) from public, anon, authenticated, service_role;
grant execute on function public.la_sync_venues(text[]) to service_role;

commit;
