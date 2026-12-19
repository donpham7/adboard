-- Revise (step 8): a resubmitted version goes back to the same reviewer; carried flags keep
-- their thread on the new version; only the system outdates flags. Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000001801', 'rv-mkt@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000001802', 'rv-rev@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000001801', 'rv-mkt@t.test', 'affiliate_user'),
  ('aaaaaaaa-0000-4000-a000-000000001802', 'rv-rev@t.test', 'compliance_reviewer');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-000000001801', 'RV Partner', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-000000001801', 'aaaaaaaa-0000-4000-a000-000000001801');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by, assignee_id) values
  ('cccccccc-0000-4000-a000-000000001801', 'bbbbbbbb-0000-4000-a000-000000001801', 'Sent back', 'rich_text',
   'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000001801', 'aaaaaaaa-0000-4000-a000-000000001802');
insert into public.submission_versions (id, submission_id, version_number, created_by) values
  ('dddddddd-0000-4000-a000-000000001801', 'cccccccc-0000-4000-a000-000000001801', 1, 'aaaaaaaa-0000-4000-a000-000000001801');
update public.submissions set status = 'changes_requested', current_version_id = 'dddddddd-0000-4000-a000-000000001801'
  where id = 'cccccccc-0000-4000-a000-000000001801';
insert into public.submission_drafts (submission_id, rich_text) values
  ('cccccccc-0000-4000-a000-000000001801', '{"type":"doc","content":[]}');
insert into public.flags (id, submission_id, rule_id, explanation, source, status) values
  ('eeeeeeee-0000-4000-a000-000000001801', 'cccccccc-0000-4000-a000-000000001801', 'UDAAP_MISLEADING_CLAIM', 'Not true.', 'ai', 'confirmed');
insert into public.flag_occurrences (flag_id, version_id, quoted_text, match_kind) values
  ('eeeeeeee-0000-4000-a000-000000001801', 'dddddddd-0000-4000-a000-000000001801', 'Everyone qualifies', 'new');
insert into public.flag_comments (flag_id, author_id, body) values
  ('eeeeeeee-0000-4000-a000-000000001801', 'aaaaaaaa-0000-4000-a000-000000001802', 'Please remove this.');

-- The writer sends version 2.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000001801","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-000000001801', 'Fixed it')$$,
  'the writer sends version 2'
);
reset role;

select results_eq(
  $$select status::text, assignee_id from public.submissions where id = 'cccccccc-0000-4000-a000-000000001801'$$,
  $$values ('in_review', 'aaaaaaaa-0000-4000-a000-000000001802'::uuid)$$,
  'version 2 goes back to the same reviewer'
);

-- The pipeline (service role) carries the flag onto version 2; its thread stays with it.
insert into public.flag_occurrences (flag_id, version_id, quoted_text, match_kind)
  select 'eeeeeeee-0000-4000-a000-000000001801', current_version_id, 'Everyone qualifies', 'carried'
  from public.submissions where id = 'cccccccc-0000-4000-a000-000000001801';
select is(
  (select count(*)::int from public.flag_occurrences where flag_id = 'eeeeeeee-0000-4000-a000-000000001801'),
  2,
  'a carried flag appears in both versions'
);
select is(
  (select count(*)::int from public.flag_comments where flag_id = 'eeeeeeee-0000-4000-a000-000000001801'),
  1,
  'a carried flag keeps its thread'
);

-- Only the system outdates a flag.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000001802","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$update public.flags set status = 'outdated' where id = 'eeeeeeee-0000-4000-a000-000000001801'$$,
  '42501', null,
  'a reviewer can''t mark a flag outdated'
);
reset role;
update public.flags set status = 'outdated' where id = 'eeeeeeee-0000-4000-a000-000000001801';
select is(
  (select status::text from public.flags where id = 'eeeeeeee-0000-4000-a000-000000001801'),
  'outdated',
  'the system can'
);

select * from finish();
rollback;
