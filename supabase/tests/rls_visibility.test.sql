-- Workspace visibility (DATA_MODEL.md §2 "Who sees what"). Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- ---------------------------------------------------------------------------
-- Fixture: one user per role, affiliate users A and B, two affiliate workspaces,
-- one submission per workspace with a version, a flag, a comment and audit history.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mgr@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000003', 'mkt@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000004', 'am@t.test',   'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000006', 'affb@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test',  'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mgr@t.test',  'compliance_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000003', 'mkt@t.test',  'marketer'),
  ('aaaaaaaa-0000-4000-a000-000000000004', 'am@t.test',   'affiliate_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'affiliate_user'),
  ('aaaaaaaa-0000-4000-a000-000000000006', 'affb@t.test', 'affiliate_user');

insert into public.workspaces (name, kind)
  select 'ClearPath Financial', 'internal'
  where not exists (select 1 from public.workspaces where kind = 'internal');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'Affiliate A', 'affiliate'),
  ('bbbbbbbb-0000-4000-a000-00000000000b', 'Affiliate B', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('bbbbbbbb-0000-4000-a000-00000000000b', 'aaaaaaaa-0000-4000-a000-000000000006'),
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000003');

insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-00000000000a', 'bbbbbbbb-0000-4000-a000-00000000000a', 'A ad', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('cccccccc-0000-4000-a000-00000000000b', 'bbbbbbbb-0000-4000-a000-00000000000b', 'B ad', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000006'),
  ('cccccccc-0000-4000-a000-00000000000c', (select id from public.workspaces where kind = 'internal'), 'Internal ad', 'rich_text', 'credit_card', 'email', 'aaaaaaaa-0000-4000-a000-000000000003');
insert into public.submission_versions (id, submission_id, version_number, created_by) values
  ('dddddddd-0000-4000-a000-00000000000a', 'cccccccc-0000-4000-a000-00000000000a', 1, 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('dddddddd-0000-4000-a000-00000000000b', 'cccccccc-0000-4000-a000-00000000000b', 1, 'aaaaaaaa-0000-4000-a000-000000000006');
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-00000000000a'
  where id = 'cccccccc-0000-4000-a000-00000000000a';
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-00000000000b'
  where id = 'cccccccc-0000-4000-a000-00000000000b';

insert into public.flags (id, submission_id, rule_id, explanation, source) values
  ('eeeeeeee-0000-4000-a000-00000000000a', 'cccccccc-0000-4000-a000-00000000000a', 'REGZ_TRIGGER_TERM_NO_APR', 'Payment without APR', 'rule'),
  ('eeeeeeee-0000-4000-a000-00000000000b', 'cccccccc-0000-4000-a000-00000000000b', 'UDAAP_GUARANTEED_APPROVAL', 'Guaranteed approval', 'rule');
insert into public.flag_comments (flag_id, author_id, body) values
  ('eeeeeeee-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000001', 'Please add the APR.'),
  ('eeeeeeee-0000-4000-a000-00000000000b', 'aaaaaaaa-0000-4000-a000-000000000001', 'Remove this claim.');
insert into public.audit_events (actor_id, actor_kind, action, workspace_id, submission_id) values
  ('aaaaaaaa-0000-4000-a000-000000000005', 'user', 'submission.submitted', 'bbbbbbbb-0000-4000-a000-00000000000a', 'cccccccc-0000-4000-a000-00000000000a'),
  ('aaaaaaaa-0000-4000-a000-000000000006', 'user', 'submission.submitted', 'bbbbbbbb-0000-4000-a000-00000000000b', 'cccccccc-0000-4000-a000-00000000000b'),
  ('aaaaaaaa-0000-4000-a000-000000000004', 'user', 'workspace.member_added', 'bbbbbbbb-0000-4000-a000-00000000000a', null);

-- ---------------------------------------------------------------------------
-- Affiliate user A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000005","role":"authenticated"}', true);
set local role authenticated;

select set_eq(
  'select id from public.workspaces',
  array['bbbbbbbb-0000-4000-a000-00000000000a']::uuid[],
  'affiliate user sees only their own workspace'
);
select set_eq(
  'select id from public.submissions',
  array['cccccccc-0000-4000-a000-00000000000a']::uuid[],
  'affiliate user sees only submissions in their workspace'
);
select is_empty(
  $$select 1 from public.submission_versions where submission_id = 'cccccccc-0000-4000-a000-00000000000b'$$,
  'affiliate user cannot see another affiliate''s versions'
);
select is_empty(
  $$select 1 from public.flags where submission_id = 'cccccccc-0000-4000-a000-00000000000b'$$,
  'affiliate user cannot see another affiliate''s flags'
);
select set_eq(
  'select flag_id from public.flag_comments',
  array['eeeeeeee-0000-4000-a000-00000000000a']::uuid[],
  'affiliate user sees the comments on their own flags only'
);
select set_eq(
  'select submission_id from public.audit_events',
  array['cccccccc-0000-4000-a000-00000000000a']::uuid[],
  'affiliate user sees the activity history of their own submissions only'
);
select isnt_empty(
  $$select 1 from public.flags where submission_id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  'affiliate user sees flags on their own submission'
);
select throws_ok(
  $$insert into public.submissions (workspace_id, title, content_type, product, channel, submitted_by)
    values ('bbbbbbbb-0000-4000-a000-00000000000b', 'Sneaky', 'url', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005')$$,
  '42501', null,
  'affiliate user cannot create a submission in another affiliate''s workspace'
);
select lives_ok(
  $$insert into public.submissions (workspace_id, title, content_type, product, channel, submitted_by)
    values ('bbbbbbbb-0000-4000-a000-00000000000a', 'New ad', 'url', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000005')$$,
  'affiliate user can create a draft in their own workspace'
);
select is_empty(
  $$select 1 from public.profiles where id = 'aaaaaaaa-0000-4000-a000-000000000006'$$,
  'affiliate user cannot see another affiliate''s users'
);
select isnt_empty(
  $$select 1 from public.profiles where id = 'aaaaaaaa-0000-4000-a000-000000000001'$$,
  'affiliate user can see the compliance reviewer they work with'
);

-- ---------------------------------------------------------------------------
-- Marketer: internal workspace + affiliate workspaces they are a member of
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000003","role":"authenticated"}', true);
set local role authenticated;

select set_eq(
  'select id from public.workspaces',
  $$select id from public.workspaces where kind = 'internal'
    union all select 'bbbbbbbb-0000-4000-a000-00000000000a'::uuid$$,
  'marketer sees the internal workspace plus affiliate workspaces they belong to'
);
select is_empty(
  $$select 1 from public.submissions where id = 'cccccccc-0000-4000-a000-00000000000b'$$,
  'marketer cannot see submissions of affiliate workspaces they do not belong to'
);

-- ---------------------------------------------------------------------------
-- Affiliate manager: all affiliate workspaces, not the internal one
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000004","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::int from public.workspaces
   where id in ('bbbbbbbb-0000-4000-a000-00000000000a', 'bbbbbbbb-0000-4000-a000-00000000000b')),
  2,
  'affiliate manager sees every affiliate workspace'
);
select is_empty(
  $$select 1 from public.workspaces where kind = 'internal'$$,
  'affiliate manager does not see the internal workspace'
);
select is_empty(
  $$select 1 from public.submissions where id = 'cccccccc-0000-4000-a000-00000000000c'$$,
  'affiliate manager does not see internal submissions'
);

-- ---------------------------------------------------------------------------
-- Compliance reviewer: everything
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::int from public.submissions
   where id in ('cccccccc-0000-4000-a000-00000000000a', 'cccccccc-0000-4000-a000-00000000000b',
                'cccccccc-0000-4000-a000-00000000000c')),
  3,
  'compliance reviewer sees submissions in every workspace'
);
select isnt_empty(
  $$select 1 from public.audit_events where submission_id is null$$,
  'compliance reviewer sees workspace-level audit events'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitors: nothing
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

select throws_ok(
  'select * from public.submissions',
  '42501', null,
  'anonymous visitors cannot read submissions'
);

reset role;
select * from finish();
rollback;
