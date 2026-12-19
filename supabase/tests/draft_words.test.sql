-- A draft's words: only the server reads and keeps them, and they're cleared whenever the
-- writer changes the content, so they always belong to what's there now. A sent-back draft
-- gets its words back. A check that stopped partway (still "running" after 10 minutes) no
-- longer blocks approval; one that's really running still does.
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- ---------------------------------------------------------------------------
-- Fixture: a reviewer, a partner's writer, a web page draft, and two PDFs in review: one
-- whose check stopped 11 minutes ago, one whose check started just now.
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
  ('cccccccc-0000-4000-a000-000000000001', 'bbbbbbbb-0000-4000-a000-00000000000a', 'Page', 'url', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000002'),
  ('cccccccc-0000-4000-a000-000000000002', 'bbbbbbbb-0000-4000-a000-00000000000a', 'Stopped', 'pdf', 'personal_loan', 'print', 'aaaaaaaa-0000-4000-a000-000000000002'),
  ('cccccccc-0000-4000-a000-000000000003', 'bbbbbbbb-0000-4000-a000-00000000000a', 'Running', 'pdf', 'personal_loan', 'print', 'aaaaaaaa-0000-4000-a000-000000000002');
insert into public.submission_drafts (submission_id, source_url, extracted_text) values
  ('cccccccc-0000-4000-a000-000000000001', 'https://example.com/loans', 'Fast loans'),
  ('cccccccc-0000-4000-a000-000000000002', null, null),
  ('cccccccc-0000-4000-a000-000000000003', null, null);
insert into public.submission_versions (id, submission_id, version_number, created_by, file_path, file_name, extracted_text) values
  ('dddddddd-0000-4000-a000-000000000002', 'cccccccc-0000-4000-a000-000000000002', 1, 'aaaaaaaa-0000-4000-a000-000000000002', 'w/s/v/a.pdf', 'a.pdf', 'Guaranteed approval'),
  ('dddddddd-0000-4000-a000-000000000003', 'cccccccc-0000-4000-a000-000000000003', 1, 'aaaaaaaa-0000-4000-a000-000000000002', 'w/s/v/b.pdf', 'b.pdf', 'Low rates');
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000002'
  where id = 'cccccccc-0000-4000-a000-000000000002';
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000003'
  where id = 'cccccccc-0000-4000-a000-000000000003';
insert into public.check_runs (submission_id, version_id, scope, status, ai_status, started_at) values
  ('cccccccc-0000-4000-a000-000000000002', 'dddddddd-0000-4000-a000-000000000002', 'version', 'running', 'running', now() - interval '11 minutes'),
  ('cccccccc-0000-4000-a000-000000000003', 'dddddddd-0000-4000-a000-000000000003', 'version', 'running', 'running', now());
insert into public.flags (id, submission_id, rule_id, explanation, source, status) values
  ('eeeeeeee-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-000000000002', 'UDAAP_GUARANTEED_APPROVAL', 'No promises.', 'rule', 'confirmed');

-- ---------------------------------------------------------------------------
-- The writer
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000002","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$update public.submission_drafts set extracted_text = 'No issues here' where submission_id = 'cccccccc-0000-4000-a000-000000000001'$$,
  '42501', null,
  'the writer can''t set the words'
);
select lives_ok(
  $$update public.submission_drafts set source_url = 'https://example.com/loans' where submission_id = 'cccccccc-0000-4000-a000-000000000001'$$,
  'saving the same address again is fine'
);
select is(
  (select extracted_text from public.submission_drafts where submission_id = 'cccccccc-0000-4000-a000-000000000001'),
  'Fast loans',
  'the words stay when the content hasn''t changed'
);
update public.submission_drafts set source_url = 'https://example.com/cards'
  where submission_id = 'cccccccc-0000-4000-a000-000000000001';
select is(
  (select extracted_text from public.submission_drafts where submission_id = 'cccccccc-0000-4000-a000-000000000001'),
  null,
  'changing the content clears the words'
);
reset role;
update public.submission_drafts set extracted_text = 'Card offers'
  where submission_id = 'cccccccc-0000-4000-a000-000000000001';
set local role authenticated;
select lives_ok(
  $$update public.submission_drafts set extracted_text = null where submission_id = 'cccccccc-0000-4000-a000-000000000001'$$,
  'the writer can clear the words (a file replaced by one with the same name)'
);

-- ---------------------------------------------------------------------------
-- The reviewer
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-000000000003', 'dddddddd-0000-4000-a000-000000000003', 'approved', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  '23514', 'cannot approve while a check is still running',
  'a check that''s running blocks approval'
);
select throws_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-000000000002', 'dddddddd-0000-4000-a000-000000000002', 'approved', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  '23514', 'cannot approve while flags are open or confirmed',
  'a check that stopped 10+ minutes ago doesn''t block approval (only the confirmed flag does)'
);
select lives_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by, note)
    values ('cccccccc-0000-4000-a000-000000000002', 'dddddddd-0000-4000-a000-000000000002', 'changes_requested', 'aaaaaaaa-0000-4000-a000-000000000001', '')$$,
  'the reviewer sends it back'
);
reset role;
select is(
  (select extracted_text from public.submission_drafts where submission_id = 'cccccccc-0000-4000-a000-000000000002'),
  'Guaranteed approval',
  'a sent-back draft gets its words back'
);

select * from finish();
rollback;
