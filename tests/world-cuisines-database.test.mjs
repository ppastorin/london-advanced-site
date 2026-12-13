import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import test from 'node:test';


const anna = '00000000-0000-4000-8000-000000000001';
const leo = '00000000-0000-4000-8000-000000000002';
const noEmail = '00000000-0000-4000-8000-000000000003';
const spoofModerator = '00000000-0000-4000-8000-000000000004';
const owner = 'test-owner-access-subject';
const terms = 'test-terms-1';
const migration = await readFile('supabase/migrations/20261213174325_world_cuisines_foundation.sql', 'utf8');
const venues = JSON.parse(await readFile('content/world-cuisines/catalogue.json', 'utf8')).map(venue => venue.id);

test("World Cuisines database keeps review, profile and moderation data within their intended roles", async t => {
  const db = new PGlite();
  t.after(() => db.close());

  async function as(role, member) {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [member ?? '']);
    await db.exec(`set role ${role}`);
  }

  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email_confirmed_at timestamptz, banned_until timestamptz);
    create table auth.sessions (id uuid primary key, user_id uuid references auth.users(id) on delete cascade, not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as
      'select jsonb_build_object(''session_id'', nullif(current_setting(''request.jwt.claim.sub'', true), ''''))';
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
  `);
  await db.exec(migration);
  await db.exec(await readFile('supabase/migrations/20261213174542_world_cuisines_review_workflow.sql', 'utf8'));
  await db.exec(await readFile('supabase/migrations/20261213182448_world_cuisines_moderation.sql', 'utf8'));
  await db.query(`insert into auth.users (id, email_confirmed_at) values ($1, now()), ($2, now()), ($3, null), ($4, now())`, [anna, leo, noEmail, spoofModerator]);
  await db.exec("insert into auth.sessions (id, user_id) select id, id from auth.users");
  const settings = (await db.query('select * from la_private.release_settings')).rows[0];
  assert.equal(settings.intake_open, false);
  assert.equal(settings.owner_subject, null);
  assert.equal(settings.terms_version, null);
  await db.query('update la_private.release_settings set terms_version = $1, owner_subject = $2', [terms, owner]);
  await as('anon');
  await assert.rejects(db.query('select public.la_member_profile()'), /permission denied/);
  await assert.rejects(db.query('select * from la_private.reviews'), /permission denied/);
  await as('authenticated', noEmail);
  await assert.rejects(db.query('select public.la_save_member_profile($1, $2, $3, $4)', ['Pat', 'Test', 'en', terms]), /verification_required/);
  await as('authenticated', anna);
  await assert.rejects(db.query('select public.la_save_member_profile($1, $2, $3, $4)', ['Anna', 'Pilot', 'it', 'stale']), /terms_required/);
  const a = await db.query('select public.la_save_member_profile($1, $2, $3, $4) as profile', [' Anna ', 'Pilot', 'it', terms]);
  assert.deepEqual(a.rows[0].profile, {firstName:'Anna',lastName:'Pilot',locale:'it',state:'active',acceptedTerms:terms,requiredTerms:terms});
  await assert.rejects(db.query('select * from la_private.member_profiles'), /permission denied/);
  await as('authenticated', leo);
  const b = (await db.query('select public.la_member_profile() as profile')).rows[0].profile;
  assert.equal(b.firstName, null);
  await db.query('select public.la_save_member_profile($1, $2, $3, $4)', ['Leo', 'Pilot', 'en', terms]);
  assert.equal((await db.query('select public.la_member_profile() as profile')).rows[0].profile.firstName, 'Leo');
  await assert.rejects(db.query('select public.la_sync_venues($1::text[])', [venues]), /permission denied/);
  await as('service_role');
  await db.query('select public.la_sync_venues($1::text[])', [venues]);
  await db.query('select public.la_sync_venues($1::text[])', [venues]);
  await assert.rejects(db.query('select public.la_sync_venues($1::text[])', [[]]), /invalid_catalogue/);
  await assert.rejects(db.query('select * from la_private.member_profiles'), /permission denied/);
  await db.exec('reset role');
  assert.equal((await db.query('select count(*)::int as n from la_private.venue_branches where active')).rows[0].n, 108);
  assert.equal((await db.query('select count(*)::int as n from la_private.reviews')).rows[0].n, 0);
  await db.query('update la_private.release_settings set intake_open = true');
  const branch = venues[0];
  const id = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  async function submit(operation, prior, text, score) {
    return (await db.query(`select public.la_submit_world_review($1,$2,$3,$4,'2026-10-01',
      $5::smallint,4::smallint,3::smallint,4::smallint,5::smallint,true,true) as review`,
      [branch, operation, prior, text, score])).rows[0].review;
  }
  async function visible() {
    return (await db.query('select public.la_public_venue_reviews($1) as public', [branch])).rows[0].public;
  }
  async function decide(subject, operation, review, revision, action) {
    return db.query('select public.la_decide_world_review($1,$2,$3,$4,$5,$6)',
      [subject, operation, review, revision, action, 'Synthetic moderation decision.']);
  }
  const firstBody = 'Fresh bread and an excellent vegetarian main.';
  const editBody = 'Fresh bread and vegetarian main on a second visit.';
  await as('authenticated', anna);
  const original = await submit(id(1), null, firstBody, 5);
  assert.equal(original.state, 'pending');
  assert.equal((await submit(id(1), null, firstBody, 5)).id, original.id);
  await assert.rejects(submit(id(1), null, editBody, 5), /operation_conflict/);
  await assert.rejects(decide(owner, id(10), original.id, id(1), 'approve'), /permission denied/);
  await as('authenticated', leo);
  assert.deepEqual((await db.query('select public.la_my_world_reviews() as reviews')).rows[0].reviews, []);
  await as('anon');
  assert.deepEqual(await visible(), { count: 0, average: null, reviews: [] });
  await as('service_role');
  await assert.rejects(decide(spoofModerator, id(10), original.id, id(1), 'approve'), /owner_required/);
  await decide(owner, id(10), original.id, id(1), 'approve');
  await decide(owner, id(10), original.id, id(1), 'approve');
  await assert.rejects(decide(owner, id(11), original.id, id(1), 'reject'), /review_changed/);
  await as('anon');
  const approved = await visible();
  assert.equal(approved.count, 1);
  assert.equal(approved.average, 5);
  assert.equal(approved.reviews[0].byline, 'Anna P.');
  assert.equal(approved.reviews[0].body, firstBody);
  for (const field of ['member_id', 'email', 'last_name']) assert.equal(approved.reviews[0][field], undefined);
  await as('authenticated', anna);
  const amended = await submit(id(2), id(1), editBody, 3);
  assert.equal(amended.id, original.id);
  assert.equal(amended.state, 'pending');
  await as('anon');
  assert.deepEqual(await visible(), approved);
  await as('service_role');
  await decide(owner, id(12), original.id, id(2), 'approve');
  await as('anon');
  assert.equal((await visible()).reviews[0].body, editBody);
  assert.equal((await visible()).average, 3);
  await as('service_role');
  const reportCmd = 'select public.la_report_world_review($1,$2,$3,$4,$5,$6,$7) as id';
  const reportFields = [id(31), original.id, id(2), 'personal_information', 'Confidential report details from a reader.', 'reader@example.test', '1'.repeat(64)];
  assert.equal((await db.query(reportCmd, reportFields)).rows[0].id, id(31));
  assert.equal((await db.query(reportCmd, reportFields)).rows[0].id, id(31));
  const getQueue = 'select public.la_world_studio_queue($1,$2) as queue';
  await assert.rejects(db.query(getQueue, ['wrong-owner', 'reports']), /owner_required/);
  const reports = (await db.query(getQueue, [owner, 'reports'])).rows[0].queue.items;
  assert.equal(reports[0].id, id(31));
  assert.equal(reports[0].reply_email, 'reader@example.test');
  const act = 'select public.la_world_studio_action($1,$2,$3,$4,$5,$6)';
  await db.query(act, [owner, id(32), id(31), 'report_resolve', 'new', 'Report assessed.']);
  assert.deepEqual((await db.query(getQueue, [owner, 'reports'])).rows[0].queue.items, []);
  await assert.rejects(db.query(act, [owner, id(33), id(31), 'report_resolve', 'new', 'Stale resolution.']), /report_changed/);
  await db.query(act, [owner, id(34), null, 'intake_pause', 'true', 'Pause intake for the test.']);
  await as('authenticated', anna);
  await assert.rejects(submit(id(4), id(2), firstBody, 4), /intake_paused/);
  await assert.rejects(db.query(getQueue, [owner, 'accounts']), /permission denied/);
  await as('service_role');
  assert.equal((await db.query(reportCmd, [id(35), ...reportFields.slice(1)])).rows[0].id, id(35));
  await db.query(act, [owner, id(36), null, 'intake_open', 'false', 'Resume intake for the test.']);
  await as('authenticated', anna);
  await submit(id(3), id(2), 'Another edit queued and then withdrawn.', 4);
  await db.query("select public.la_withdraw_world_review($1,$2,'draft')", [branch, id(3)]);
  await as('anon');
  assert.equal((await visible()).reviews[0].body, editBody);
  await as('authenticated', anna);
  await submit(id(4), id(2), 'This edit will be returned with a reason.', 4);
  await as('service_role');
  await decide(owner, id(37), original.id, id(4), 'return');
  await as('authenticated', anna);
  const appealQuery = 'select public.la_appeal_world_review($1,$2,$3) as id';
  const appealFields = [branch, id(4), 'Please reconsider this decision.'];
  const appeal = (await db.query(appealQuery, appealFields)).rows[0].id;
  assert.equal((await db.query(appealQuery, appealFields)).rows[0].id, appeal);
  await as('service_role');
  assert.equal((await db.query(getQueue, [owner, 'appeals'])).rows[0].queue.items[0].id, appeal);
  await db.query(act, [owner, id(38), appeal, 'appeal_restore', 'new', 'Appeal considered.']);
  await as('anon');
  assert.equal((await visible()).reviews[0].revision_id, id(4));
  await as('service_role');
  await db.query(act, [owner, id(39), anna, 'account_suspend', 'active', 'Account review.']);
  await as('authenticated', anna);
  await assert.rejects(submit(id(5), id(4), firstBody, 5), /contribution_unavailable/);
  await as('service_role');
  await db.query(act, [owner, id(40), anna, 'account_reactivate', 'suspended', 'Account restored.']);
  await as('authenticated', anna);
  await assert.rejects(db.query("select public.la_request_member_data($1,$2,'closure')", [anna,id(13)]), /permission denied/);
  await as('service_role');
  await db.query("select public.la_request_member_data($1,$2,'closure')", [anna,id(13)]);
  await db.query("select public.la_request_member_data($1,$2,'closure')", [anna,id(13)]);
  await as('anon');
  assert.deepEqual(await visible(), { count: 0, average: null, reviews: [] });
  await as('authenticated', anna);
  await assert.rejects(db.query('select public.la_save_member_profile($1, $2, $3, $4)', ['Anna', 'Pilot', 'it', terms]), /account_closing/);
  await assert.rejects(submit(id(6), id(4), firstBody, 5), /contribution_unavailable/);
  await db.exec('reset role');
  await db.query('delete from auth.users where id = $1', [anna]);
  assert.equal((await db.query('select count(*)::int as n from la_private.terms_acceptance where member_id = $1', [anna])).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int as n from la_private.reviews where member_id = $1', [anna])).rows[0].n, 0);
  await db.query('delete from auth.sessions where user_id = $1', [leo]);
  await as('authenticated', leo);
  assert.equal((await db.query('select public.la_member_profile() as profile')).rows[0].profile, null);
});
