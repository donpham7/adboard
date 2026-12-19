-- Sending a draft for review (submit_draft): who can send, what version 1 holds,
-- and that a sent submission can't be sent again or edited.
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- ---------------------------------------------------------------------------
-- Fixture: partner user A (member of workspace A), partner user B (workspace B only),
-- and two drafts in workspace A: one with content, one without.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-0000000000a1', 'sub-a@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-0000000000b1', 'sub-b@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-0000000000a1', 'sub-a@t.test', 'affiliate_user'),
  ('aaaaaaaa-0000-4000-a000-0000000000b1', 'sub-b@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-0000000000a0', 'Submit A', 'affiliate'),
  ('bbbbbbbb-0000-4000-a000-0000000000b0', 'Submit B', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-0000000000a0', 'aaaaaaaa-0000-4000-a000-0000000000a1'),
  ('bbbbbbbb-0000-4000-a000-0000000000b0', 'aaaaaaaa-0000-4000-a000-0000000000b1');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-0000000000a1', 'bbbbbbbb-0000-4000-a000-0000000000a0', 'Has content', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-0000000000a1'),
  ('cccccccc-0000-4000-a000-0000000000a2', 'bbbbbbbb-0000-4000-a000-0000000000a0', 'Empty',       'rich_text', 'credit_card',   'email', 'aaaaaaaa-0000-4000-a000-0000000000a1');
insert into public.submission_drafts (submission_id, rich_text) values
  ('cccccccc-0000-4000-a000-0000000000a1', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Low rates"}]}]}');

-- ---------------------------------------------------------------------------
-- Someone outside the workspace can't send it
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-0000000000a1')$$,
  'P0002', null,
  'a person outside the workspace cannot send the draft (it is invisible to them)'
);

-- ---------------------------------------------------------------------------
-- The workspace member sends it
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-0000000000a2')$$,
  '23514', 'the draft has no content yet',
  'a draft with no content cannot be sent'
);

select lives_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-0000000000a1', '  Spring launch  ')$$,
  'a workspace member can send their draft'
);

select results_eq(
  $$select status::text, (current_version_id is not null) from public.submissions
    where id = 'cccccccc-0000-4000-a000-0000000000a1'$$,
  $$values ('in_review', true)$$,
  'the submission is in review and points at the new version'
);

select results_eq(
  $$select version_number, submit_note, created_by, rich_text->'content'->0->'content'->0->>'text'
    from public.submission_versions where submission_id = 'cccccccc-0000-4000-a000-0000000000a1'$$,
  $$values (1, 'Spring launch', 'aaaaaaaa-0000-4000-a000-0000000000a1'::uuid, 'Low rates')$$,
  'version 1 holds the draft content, the trimmed note and the sender'
);

select is(
  (select extracted_text from public.submission_versions where submission_id = 'cccccccc-0000-4000-a000-0000000000a1'),
  null,
  'extracted text is left for the server to fill in'
);

select throws_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-0000000000a1')$$,
  '23514', 'only a draft can be sent for review',
  'a submission in review cannot be sent again'
);

-- The working copy is locked while in review.
update public.submission_drafts set rich_text = '{"type":"doc"}'
  where submission_id = 'cccccccc-0000-4000-a000-0000000000a1';
select is(
  (select rich_text->'content'->0->'content'->0->>'text' from public.submission_drafts
    where submission_id = 'cccccccc-0000-4000-a000-0000000000a1'),
  'Low rates',
  'the draft cannot be edited while it is in review'
);

-- Product and channel are fixed once in review.
select throws_ok(
  $$update public.submissions set product = 'mortgage_prequal' where id = 'cccccccc-0000-4000-a000-0000000000a1'$$,
  '42501', null,
  'product cannot change while in review'
);

-- Sent work can't be deleted.
delete from public.submissions where id = 'cccccccc-0000-4000-a000-0000000000a1';
select is(
  (select count(*)::int from public.submissions where id = 'cccccccc-0000-4000-a000-0000000000a1'),
  1,
  'a sent submission cannot be deleted'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitors can't call it at all
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-0000000000a2')$$,
  '42501', null,
  'anonymous visitors cannot send anything'
);

select * from finish();
rollback;
