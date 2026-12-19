-- The manager's throughput numbers (step 11) on a small fixture with known timestamps.
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Start from nothing: set aside every existing decision and every waiting submission, so the
-- numbers below come from this fixture alone. Triggers are off (inside this transaction only)
-- so the fixture can backdate decisions, which the database otherwise stamps with now().
alter table public.review_decisions disable trigger user;
alter table public.submissions disable trigger user;
delete from public.review_decisions;
update public.submissions set status = 'withdrawn' where status = 'in_review';

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000b01', 't-rev1@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000b02', 't-rev2@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000b03', 't-mgr@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000b04', 't-aff@t.test',  'authenticated', 'authenticated', now());
insert into public.profiles (id, email, full_name, role) values
  ('aaaaaaaa-0000-4000-a000-000000000b01', 't-rev1@t.test', 'Priya Nair', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000b02', 't-rev2@t.test', 'Marcus Webb', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000b03', 't-mgr@t.test',  'Dana Ortiz', 'compliance_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000b04', 't-aff@t.test',  'Sam Lee', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-000000000b0a', 'Throughput partner', 'affiliate');

-- Submissions:
--   T1: v1 sent 12 days ago, changes requested 10 days ago (2 days); v2 sent 5 days ago,
--       approved 4 days ago (1 day). First decision (changes) in the current window.
--   T2: v1 sent 3 days ago, approved 2 days ago after 4 hours. First decision: approved, current.
--   T3: v1 sent 40 days ago, approved 38 days ago (2 days). First decision approved, previous.
--   T4: v1 sent 50 days ago, rejected 45 days ago (5 days). First decision rejected, previous.
--   T5: in review now, current version sent 6 hours ago.
--   T6: in review now, current version sent 2 days ago (the oldest wait).
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by, status) values
  ('cccccccc-0000-4000-a000-000000000b01', 'bbbbbbbb-0000-4000-a000-000000000b0a', 'T1', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000b04', 'approved'),
  ('cccccccc-0000-4000-a000-000000000b02', 'bbbbbbbb-0000-4000-a000-000000000b0a', 'T2', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000b04', 'approved'),
  ('cccccccc-0000-4000-a000-000000000b03', 'bbbbbbbb-0000-4000-a000-000000000b0a', 'T3', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000b04', 'approved'),
  ('cccccccc-0000-4000-a000-000000000b04', 'bbbbbbbb-0000-4000-a000-000000000b0a', 'T4', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000b04', 'rejected'),
  ('cccccccc-0000-4000-a000-000000000b05', 'bbbbbbbb-0000-4000-a000-000000000b0a', 'T5', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000b04', 'in_review'),
  ('cccccccc-0000-4000-a000-000000000b06', 'bbbbbbbb-0000-4000-a000-000000000b0a', 'T6', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000b04', 'in_review');
insert into public.submission_versions (id, submission_id, version_number, created_by, created_at) values
  ('dddddddd-0000-4000-a000-000000000b11', 'cccccccc-0000-4000-a000-000000000b01', 1, 'aaaaaaaa-0000-4000-a000-000000000b04', now() - interval '12 days'),
  ('dddddddd-0000-4000-a000-000000000b12', 'cccccccc-0000-4000-a000-000000000b01', 2, 'aaaaaaaa-0000-4000-a000-000000000b04', now() - interval '5 days'),
  ('dddddddd-0000-4000-a000-000000000b21', 'cccccccc-0000-4000-a000-000000000b02', 1, 'aaaaaaaa-0000-4000-a000-000000000b04', now() - interval '3 days'),
  ('dddddddd-0000-4000-a000-000000000b31', 'cccccccc-0000-4000-a000-000000000b03', 1, 'aaaaaaaa-0000-4000-a000-000000000b04', now() - interval '40 days'),
  ('dddddddd-0000-4000-a000-000000000b41', 'cccccccc-0000-4000-a000-000000000b04', 1, 'aaaaaaaa-0000-4000-a000-000000000b04', now() - interval '50 days'),
  ('dddddddd-0000-4000-a000-000000000b51', 'cccccccc-0000-4000-a000-000000000b05', 1, 'aaaaaaaa-0000-4000-a000-000000000b04', now() - interval '6 hours'),
  ('dddddddd-0000-4000-a000-000000000b61', 'cccccccc-0000-4000-a000-000000000b06', 1, 'aaaaaaaa-0000-4000-a000-000000000b04', now() - interval '2 days');
update public.submissions set current_version_id = 'dddddddd-0000-4000-a000-000000000b12' where id = 'cccccccc-0000-4000-a000-000000000b01';
update public.submissions set current_version_id = 'dddddddd-0000-4000-a000-000000000b21' where id = 'cccccccc-0000-4000-a000-000000000b02';
update public.submissions set current_version_id = 'dddddddd-0000-4000-a000-000000000b31' where id = 'cccccccc-0000-4000-a000-000000000b03';
update public.submissions set current_version_id = 'dddddddd-0000-4000-a000-000000000b41' where id = 'cccccccc-0000-4000-a000-000000000b04';
update public.submissions set current_version_id = 'dddddddd-0000-4000-a000-000000000b51' where id = 'cccccccc-0000-4000-a000-000000000b05';
update public.submissions set current_version_id = 'dddddddd-0000-4000-a000-000000000b61' where id = 'cccccccc-0000-4000-a000-000000000b06';

insert into public.review_decisions (submission_id, version_id, decision, note, decided_by, decided_at) values
  -- current window: Priya decides T1 v1 (2 days) and T2 (4 hours); Marcus decides T1 v2 (1 day)
  ('cccccccc-0000-4000-a000-000000000b01', 'dddddddd-0000-4000-a000-000000000b11', 'changes_requested', null, 'aaaaaaaa-0000-4000-a000-000000000b01', now() - interval '10 days'),
  ('cccccccc-0000-4000-a000-000000000b01', 'dddddddd-0000-4000-a000-000000000b12', 'approved', null, 'aaaaaaaa-0000-4000-a000-000000000b02', now() - interval '4 days'),
  ('cccccccc-0000-4000-a000-000000000b02', 'dddddddd-0000-4000-a000-000000000b21', 'approved', null, 'aaaaaaaa-0000-4000-a000-000000000b01', now() - interval '3 days' + interval '4 hours'),
  -- previous window: T3 approved after 2 days, T4 rejected after 5 days
  ('cccccccc-0000-4000-a000-000000000b03', 'dddddddd-0000-4000-a000-000000000b31', 'approved', null, 'aaaaaaaa-0000-4000-a000-000000000b02', now() - interval '38 days'),
  ('cccccccc-0000-4000-a000-000000000b04', 'dddddddd-0000-4000-a000-000000000b41', 'rejected', 'Not allowed', 'aaaaaaaa-0000-4000-a000-000000000b02', now() - interval '45 days');

alter table public.review_decisions enable trigger user;
alter table public.submissions enable trigger user;

-- ---------------------------------------------------------------------------
-- Only the compliance manager
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000b01","role":"authenticated"}', true);
set local role authenticated;
select throws_ok('select public.throughput()', '42501', null, 'reviewers cannot see throughput');

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000b04","role":"authenticated"}', true);
set local role authenticated;
select throws_ok('select public.throughput()', '42501', null, 'partner users cannot see throughput');

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000b03","role":"authenticated"}', true);
set local role authenticated;

create temp table t on commit drop as select public.throughput(30) as j;

select is((select (j -> 'current' ->> 'reviewed')::int from t), 3,
  'ads reviewed counts every decision in the last 30 days');
select is((select (j -> 'previous' ->> 'reviewed')::int from t), 2,
  'and every decision in the 30 days before');

-- Current: 4 h, 1 day, 2 days -> median 1 day. Previous: 2 days, 5 days -> median 3.5 days.
select is((select (j -> 'current' ->> 'median_seconds')::numeric from t), 86400::numeric,
  'median time to decision runs from the version being sent to its decision');
select is((select (j -> 'previous' ->> 'median_seconds')::numeric from t), 302400::numeric,
  'the median of an even count is the midpoint');

-- First decisions: T1 changes + T2 approved in the current window; T3 approved + T4 rejected before.
select results_eq(
  $$select (j -> 'current' ->> 'first_total')::int, (j -> 'current' ->> 'first_approved')::int from t$$,
  $$values (2, 1)$$,
  'first-time approval only looks at each submission''s first decision');
select results_eq(
  $$select (j -> 'previous' ->> 'first_total')::int, (j -> 'previous' ->> 'first_approved')::int from t$$,
  $$values (2, 1)$$,
  'and does the same for the 30 days before');

select is((select (j -> 'waiting' ->> 'count')::int from t), 2, 'waiting now counts what is in review');
select ok((select abs((j -> 'waiting' ->> 'oldest_seconds')::numeric - 172800) < 5 from t),
  'the oldest wait runs from when its current version was sent');

select results_eq(
  $$select r ->> 'name', (r ->> 'decisions')::int, (r ->> 'median_seconds')::numeric
    from t, jsonb_array_elements(j -> 'reviewers') r$$,
  $$values ('Priya Nair', 2, 93600::numeric), ('Marcus Webb', 1, 86400::numeric)$$,
  'the reviewer table counts the last 30 days, busiest first, with each median');

-- A shorter window only sees the last 7 days: T1 v2 (1 day) and T2 (4 hours).
select is((select (public.throughput(7) -> 'current' ->> 'reviewed')::int), 2,
  'the window length is a parameter');

select throws_ok('select public.throughput(0)', '22023', null, 'the window must be at least a day');

select * from finish();
rollback;
