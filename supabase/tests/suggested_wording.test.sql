-- Suggested wording: a reviewer can write it while the submission is in review, and the
-- database records who did; writers can't change it, nobody can fake who wrote it, and it
-- can't change once the review is over or on a flag that no longer applies.
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- ---------------------------------------------------------------------------
-- Fixture: a reviewer, a partner's writer, one submission in review with an open flag and an
-- outdated flag, and one sent back (changes requested) with a confirmed flag.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mkt@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mkt@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'Partner', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000002');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-000000000001', 'bbbbbbbb-0000-4000-a000-00000000000a', 'In review', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000002'),
  ('cccccccc-0000-4000-a000-000000000002', 'bbbbbbbb-0000-4000-a000-00000000000a', 'Sent back', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000002');
insert into public.submission_versions (id, submission_id, version_number, created_by) values
  ('dddddddd-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-000000000001', 1, 'aaaaaaaa-0000-4000-a000-000000000002'),
  ('dddddddd-0000-4000-a000-000000000002', 'cccccccc-0000-4000-a000-000000000002', 1, 'aaaaaaaa-0000-4000-a000-000000000002');
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000001'
  where id = 'cccccccc-0000-4000-a000-000000000001';
update public.submissions set status = 'changes_requested', current_version_id = 'dddddddd-0000-4000-a000-000000000002'
  where id = 'cccccccc-0000-4000-a000-000000000002';
insert into public.flags (id, submission_id, rule_id, explanation, suggested_fix, source, status) values
  ('eeeeeeee-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-000000000001', 'UDAAP_GUARANTEED_APPROVAL', 'No promises.', 'From the check', 'rule', 'open'),
  ('eeeeeeee-0000-4000-a000-000000000002', 'cccccccc-0000-4000-a000-000000000001', 'UDAAP_GUARANTEED_APPROVAL', 'No promises.', null, 'rule', 'outdated'),
  ('eeeeeeee-0000-4000-a000-000000000003', 'cccccccc-0000-4000-a000-000000000002', 'UDAAP_GUARANTEED_APPROVAL', 'No promises.', 'From the check', 'rule', 'confirmed');

-- Wording from the check has no author.
select is(
  (select suggested_fix_by from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001'),
  null,
  'wording from the check has no author'
);

-- ---------------------------------------------------------------------------
-- The reviewer
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$update public.flags set suggested_fix = '  Fast decisions  ' where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  'a reviewer can write wording while the submission is in review'
);
select results_eq(
  $$select suggested_fix, suggested_fix_by from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  $$values ('Fast decisions'::text, 'aaaaaaaa-0000-4000-a000-000000000001'::uuid)$$,
  'the wording is trimmed and the reviewer is recorded as its author'
);
select lives_ok(
  $$update public.flags set suggested_fix = '   ' where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  'a reviewer can clear the wording'
);
select is(
  (select suggested_fix from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001'),
  null,
  'blank wording is stored as none'
);
select throws_ok(
  $$update public.flags set suggested_fix_by = 'aaaaaaaa-0000-4000-a000-000000000002' where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  '42501', null,
  'nobody can set who wrote the wording'
);
select throws_ok(
  $$update public.flags set suggested_fix = 'Too late' where id = 'eeeeeeee-0000-4000-a000-000000000003'$$,
  '42501', null,
  'wording can''t change once the ad is sent back'
);
select throws_ok(
  $$update public.flags set suggested_fix = 'Old flag' where id = 'eeeeeeee-0000-4000-a000-000000000002'$$,
  '42501', null,
  'wording can''t change on a flag that no longer applies'
);
select throws_ok(
  $$update public.flags set suggested_fix = repeat('a', 1001) where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  '23514', null,
  'wording is at most 1,000 characters'
);

-- ---------------------------------------------------------------------------
-- The writer: can read it, can't change it
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000002","role":"authenticated"}', true);
set local role authenticated;

update public.flags set suggested_fix = 'Marketer wording' where id = 'eeeeeeee-0000-4000-a000-000000000001';
select is(
  (select count(*)::int from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001' and suggested_fix = 'Marketer wording'),
  0,
  'a writer can''t change the suggested wording'
);
select is(
  (select count(*)::int from public.flags where submission_id = 'cccccccc-0000-4000-a000-000000000002' and suggested_fix = 'From the check'),
  1,
  'the writer can read the suggested wording'
);

select * from finish();
rollback;
