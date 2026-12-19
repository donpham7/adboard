-- Step 5 (Review): flags added by hand, "Something else", comments from both sides, flag
-- decisions, and Start next review skipping work whose decision is still in its undo window.
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000e01', 'rev5@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000e02', 'aff5@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000e99', 'parked5@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000e01', 'rev5@t.test', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000e02', 'aff5@t.test', 'affiliate_user'),
  ('aaaaaaaa-0000-4000-a000-000000000e99', 'parked5@t.test', 'compliance_reviewer');
-- Work already waiting in this database (e.g. from local testing) goes to someone else.
update public.submissions set assignee_id = 'aaaaaaaa-0000-4000-a000-000000000e99'
  where status = 'in_review' and assignee_id is null;

insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-000000000e00', 'Review partner', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-000000000e00', 'aaaaaaaa-0000-4000-a000-000000000e02');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-000000000e01', 'bbbbbbbb-0000-4000-a000-000000000e00', 'First', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000e02'),
  ('cccccccc-0000-4000-a000-000000000e02', 'bbbbbbbb-0000-4000-a000-000000000e00', 'Second', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000e02');
insert into public.submission_versions (id, submission_id, version_number, rich_text, created_at) values
  ('dddddddd-0000-4000-a000-000000000e01', 'cccccccc-0000-4000-a000-000000000e01', 1, '{"type":"doc"}', now() - interval '2 hours'),
  ('dddddddd-0000-4000-a000-000000000e02', 'cccccccc-0000-4000-a000-000000000e02', 1, '{"type":"doc"}', now() - interval '1 hour');
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000e01'
  where id = 'cccccccc-0000-4000-a000-000000000e01';
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000e02'
  where id = 'cccccccc-0000-4000-a000-000000000e02';

select is(
  (select kind::text from public.rules where id = 'REVIEWER_OTHER'),
  'manual',
  '"Something else" is a reviewer-only rule'
);

-- ---------------------------------------------------------------------------
-- Reviewer
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000e01","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.flags (id, submission_id, rule_id, explanation, source, created_by)
    values ('eeeeeeee-0000-4000-a000-000000000e01', 'cccccccc-0000-4000-a000-000000000e01', 'REVIEWER_OTHER',
            '"Beat any bank" is a comparison we can''t back up.', 'manual', 'aaaaaaaa-0000-4000-a000-000000000e01')$$,
  'a reviewer can flag something no rule covers'
);
select lives_ok(
  $$insert into public.flag_occurrences (flag_id, version_id, quoted_text, location, match_kind)
    values ('eeeeeeee-0000-4000-a000-000000000e01', 'dddddddd-0000-4000-a000-000000000e01', 'beat any bank',
            '{"type":"text","field":"body","start":4,"end":17}', 'new')$$,
  'and mark where it is'
);
select lives_ok(
  $$update public.flags set status = 'confirmed' where id = 'eeeeeeee-0000-4000-a000-000000000e01'$$,
  'a reviewer can confirm a flag'
);
select is(
  (select f.status::text || ' by ' || p.email
   from public.flags f join public.profiles p on p.id = f.reviewed_by
   where f.id = 'eeeeeeee-0000-4000-a000-000000000e01'),
  'confirmed by rev5@t.test',
  'confirming a flag records who did it'
);
select throws_ok(
  $$update public.flags set status = 'dismissed' where id = 'eeeeeeee-0000-4000-a000-000000000e01'$$,
  '23514', null,
  'dismissing needs a reason'
);
select is(
  public.start_next_review(array['cccccccc-0000-4000-a000-000000000e01']::uuid[]),
  'cccccccc-0000-4000-a000-000000000e02'::uuid,
  'Start next review passes over a submission whose decision is waiting to save'
);
select is(
  public.start_next_review(),
  'cccccccc-0000-4000-a000-000000000e02'::uuid,
  'without a skip list it returns the work already taken'
);

reset role;
update public.rules set active = false where id = 'UDAAP_GUARANTEED_APPROVAL';
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000e01","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.flags (submission_id, rule_id, explanation, source, created_by)
    values ('cccccccc-0000-4000-a000-000000000e01', 'UDAAP_GUARANTEED_APPROVAL', 'x', 'manual', 'aaaaaaaa-0000-4000-a000-000000000e01')$$,
  '42501', null,
  'a switched-off rule can''t be used for a new flag'
);

-- ---------------------------------------------------------------------------
-- Partner user
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000e02","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$insert into public.flags (submission_id, rule_id, explanation, source, created_by)
    values ('cccccccc-0000-4000-a000-000000000e01', 'REVIEWER_OTHER', 'x', 'manual', 'aaaaaaaa-0000-4000-a000-000000000e02')$$,
  '42501', null,
  'a partner user can''t add flags'
);
select lives_ok(
  $$insert into public.flag_comments (flag_id, author_id, body)
    values ('eeeeeeee-0000-4000-a000-000000000e01', 'aaaaaaaa-0000-4000-a000-000000000e02', 'We can drop that line.')$$,
  'a partner user can reply on a flag about their submission'
);

select * from finish();
rollback;
