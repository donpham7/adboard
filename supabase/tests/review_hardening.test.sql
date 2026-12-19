-- Server-only writes and review safeguards: users can't fake extraction, check results,
-- audit entries or notifications; what an asset is can't change once it's in review;
-- approval waits for running checks.
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- ---------------------------------------------------------------------------
-- Fixture: a reviewer, affiliate user A, an in-review submission with v1 and a running check,
-- a draft submission, and a notification for A.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test',  'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'Affiliate A', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000005');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-000000000001', 'bbbbbbbb-0000-4000-a000-00000000000a', 'In review', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('cccccccc-0000-4000-a000-000000000002', 'bbbbbbbb-0000-4000-a000-00000000000a', 'Draft', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005');
insert into public.submission_versions (id, submission_id, version_number, created_by) values
  ('dddddddd-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-000000000001', 1, 'aaaaaaaa-0000-4000-a000-000000000005');
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000001'
  where id = 'cccccccc-0000-4000-a000-000000000001';
insert into public.check_runs (id, submission_id, version_id, scope, status, ai_status) values
  ('99999999-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-000000000001',
   'dddddddd-0000-4000-a000-000000000001', 'version', 'running', 'running');
insert into public.notifications (id, user_id, title, body, url) values
  ('88888888-0000-4000-a000-000000000001', 'aaaaaaaa-0000-4000-a000-000000000005', 'Assigned to you',
   'Someone gave you “Asset” to review.', '/submissions/cccccccc-0000-4000-a000-000000000001');

-- ---------------------------------------------------------------------------
-- Affiliate user A: server-only data is read-only
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000005","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$insert into public.submission_versions (submission_id, version_number, extracted_text, created_by)
    values ('cccccccc-0000-4000-a000-000000000002', 1, 'Totally compliant text', 'aaaaaaaa-0000-4000-a000-000000000005')$$,
  '42501', null,
  'submitters cannot supply the extracted text the checks run on'
);
select throws_ok(
  $$update public.submission_versions set extracted_text = 'Totally compliant text'
    where id = 'dddddddd-0000-4000-a000-000000000001'$$,
  '42501', null,
  'submitters cannot write extracted text onto a version'
);
select throws_ok(
  $$insert into public.check_runs (submission_id, version_id, scope, status)
    values ('cccccccc-0000-4000-a000-000000000001', 'dddddddd-0000-4000-a000-000000000001', 'version', 'done')$$,
  '42501', null,
  'users cannot create check runs'
);
select throws_ok(
  $$update public.check_runs set status = 'done' where id = '99999999-0000-4000-a000-000000000001'$$,
  '42501', null,
  'users cannot mark a check as done'
);
select throws_ok(
  $$insert into public.audit_events (actor_id, actor_kind, action, workspace_id, submission_id)
    values ('aaaaaaaa-0000-4000-a000-000000000005', 'user', 'flag.dismissed',
            'bbbbbbbb-0000-4000-a000-00000000000a', 'cccccccc-0000-4000-a000-000000000001')$$,
  '42501', null,
  'users cannot write audit events'
);
select throws_ok(
  $$insert into public.notifications (user_id, title, body, url)
    values ('aaaaaaaa-0000-4000-a000-000000000001', 'Approved', 'Fake approval', '/queue')$$,
  '42501', null,
  'users cannot send notifications'
);
select lives_ok(
  $$update public.notifications set read_at = now() where id = '88888888-0000-4000-a000-000000000001'$$,
  'users can still mark their own notifications read'
);

-- ---------------------------------------------------------------------------
-- What an asset is stays fixed once it's in review
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.submissions set product = 'mortgage_prequal' where id = 'cccccccc-0000-4000-a000-000000000001'$$,
  '42501', null,
  'product cannot change while a submission is in review'
);
select lives_ok(
  $$update public.submissions set channel = 'email' where id = 'cccccccc-0000-4000-a000-000000000002'$$,
  'product and channel can change while drafting'
);
select throws_ok(
  $$update public.submissions set content_type = 'pdf' where id = 'cccccccc-0000-4000-a000-000000000002'$$,
  '42501', null,
  'content type never changes'
);

-- ---------------------------------------------------------------------------
-- Reviewer: approval waits for running checks
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-000000000001', 'dddddddd-0000-4000-a000-000000000001', 'approved', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  '23514', null,
  'cannot approve while a check on the version is still running'
);

reset role;
update public.check_runs set status = 'failed', error = 'AI unavailable'
  where id = '99999999-0000-4000-a000-000000000001';
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-000000000001', 'dddddddd-0000-4000-a000-000000000001', 'approved', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  'a failed check does not block approval'
);

reset role;
select is(
  (select file_size_limit from storage.buckets where id = 'submission-files'),
  26214400::bigint,
  'uploads are capped at 25 MB per file'
);

select * from finish();
rollback;
