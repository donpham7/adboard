-- The review loop from design/DESIGN.md: reopening flags, rejection reasons, and
-- "Start next review" (own work first, then the next unassigned item, never the same one twice).
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Park any unassigned work already in a local database with a reviewer this test never uses,
-- so "Start next review" only sees the fixture below.
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000099', 'parked@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000099', 'parked@t.test', 'compliance_reviewer');
update public.submissions set assignee_id = 'aaaaaaaa-0000-4000-a000-000000000099'
  where status = 'in_review' and assignee_id is null;

-- ---------------------------------------------------------------------------
-- Fixture: two reviewers, a manager, affiliate user A, and three in-review submissions in
-- workspace A: S1 low risk but overdue (waiting 3 days), S2 high risk and new, S3 for decisions.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev1@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000007', 'rev2@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mgr@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev1@t.test', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000007', 'rev2@t.test', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mgr@t.test',  'compliance_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'Affiliate A', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000005');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-000000000001', 'bbbbbbbb-0000-4000-a000-00000000000a', 'S1 overdue', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('cccccccc-0000-4000-a000-000000000002', 'bbbbbbbb-0000-4000-a000-00000000000a', 'S2 risky',   'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('cccccccc-0000-4000-a000-000000000003', 'bbbbbbbb-0000-4000-a000-00000000000a', 'S3 decide',  'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005');
insert into public.submission_versions (id, submission_id, version_number, created_by, created_at) values
  ('dddddddd-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-000000000001', 1, 'aaaaaaaa-0000-4000-a000-000000000005', now() - interval '3 days'),
  ('dddddddd-0000-4000-a000-000000000002', 'cccccccc-0000-4000-a000-000000000002', 1, 'aaaaaaaa-0000-4000-a000-000000000005', now() - interval '1 hour'),
  ('dddddddd-0000-4000-a000-000000000003', 'cccccccc-0000-4000-a000-000000000003', 1, 'aaaaaaaa-0000-4000-a000-000000000005', now());
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000001', risk_score = 2
  where id = 'cccccccc-0000-4000-a000-000000000001';
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000002', risk_score = 9
  where id = 'cccccccc-0000-4000-a000-000000000002';
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000003', risk_score = 5,
  assignee_id = 'aaaaaaaa-0000-4000-a000-000000000002'
  where id = 'cccccccc-0000-4000-a000-000000000003';
insert into public.flags (id, submission_id, rule_id, explanation, source, status, dismiss_reason) values
  ('eeeeeeee-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-000000000003', 'UDAAP_MISLEADING_CLAIM', 'Implies everyone qualifies', 'ai', 'dismissed', 'Fine in context'),
  ('eeeeeeee-0000-4000-a000-000000000002', 'cccccccc-0000-4000-a000-000000000003', 'REGZ_TRIGGER_TERM_NO_APR', 'Payment without APR', 'rule', 'outdated', null);

-- ---------------------------------------------------------------------------
-- Affiliate user: can't reopen flags or start reviews
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000005","role":"authenticated"}', true);
set local role authenticated;

update public.flags set status = 'open' where id = 'eeeeeeee-0000-4000-a000-000000000001';
select is(
  (select status::text from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001'),
  'dismissed',
  'submitters cannot reopen a flag'
);
select throws_ok('select public.start_next_review()', '42501', null,
  'only compliance staff can start a review');

-- ---------------------------------------------------------------------------
-- Manager: reopen, outdated stays system-only, rejection needs a reason
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000002","role":"authenticated"}', true);
set local role authenticated;

update public.flags set status = 'open' where id = 'eeeeeeee-0000-4000-a000-000000000001';
select results_eq(
  $$select status::text, dismiss_reason, reviewed_by from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  $$values ('open', null::text, 'aaaaaaaa-0000-4000-a000-000000000002'::uuid)$$,
  'reviewers can reopen a dismissed flag, which clears the dismiss reason'
);
select throws_ok(
  $$update public.flags set status = 'outdated' where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  '42501', null,
  'reviewers cannot mark a flag as no longer applying'
);
select throws_ok(
  $$update public.flags set status = 'open' where id = 'eeeeeeee-0000-4000-a000-000000000002'$$,
  '42501', null,
  'a flag that no longer applies cannot be reopened'
);
select throws_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-000000000003', 'dddddddd-0000-4000-a000-000000000003', 'rejected', 'aaaaaaaa-0000-4000-a000-000000000002')$$,
  '23514', null,
  'a rejection without a reason is refused'
);
select lives_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, note, decided_by)
    values ('cccccccc-0000-4000-a000-000000000003', 'dddddddd-0000-4000-a000-000000000003', 'rejected',
            'LoanCompareSite may not promote mortgage products', 'aaaaaaaa-0000-4000-a000-000000000002')$$,
  'a rejection with a reason is recorded'
);

-- ---------------------------------------------------------------------------
-- Start next review
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select is(public.start_next_review(), 'cccccccc-0000-4000-a000-000000000001'::uuid,
  'overdue work comes first, even when another item is riskier');
select is(
  (select assignee_id from public.submissions where id = 'cccccccc-0000-4000-a000-000000000001'),
  'aaaaaaaa-0000-4000-a000-000000000001'::uuid,
  'starting a review assigns it to you'
);
select is(public.start_next_review(), 'cccccccc-0000-4000-a000-000000000001'::uuid,
  'your own assigned work comes before taking new work');

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000007","role":"authenticated"}', true);
set local role authenticated;

select is(public.start_next_review(), 'cccccccc-0000-4000-a000-000000000002'::uuid,
  'a second reviewer gets the next item, never one already taken');

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000002","role":"authenticated"}', true);
set local role authenticated;

select is(public.start_next_review(), null::uuid,
  'nothing to review returns null');

select * from finish();
rollback;
