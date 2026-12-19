-- Flag status, review decisions, status transitions and the risk score
-- (DATA_MODEL.md §4–§7). Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- ---------------------------------------------------------------------------
-- Fixture: a reviewer, affiliate users A and B, an in-review submission in each
-- affiliate workspace (A has a draft, v1 and two open flags).
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000006', 'affb@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000001', 'rev@t.test',  'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'affiliate_user'),
  ('aaaaaaaa-0000-4000-a000-000000000006', 'affb@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'Affiliate A', 'affiliate'),
  ('bbbbbbbb-0000-4000-a000-00000000000b', 'Affiliate B', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('bbbbbbbb-0000-4000-a000-00000000000b', 'aaaaaaaa-0000-4000-a000-000000000006');

insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-00000000000a', 'bbbbbbbb-0000-4000-a000-00000000000a', 'A ad', 'email', 'personal_loan', 'email', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('cccccccc-0000-4000-a000-00000000000b', 'bbbbbbbb-0000-4000-a000-00000000000b', 'B ad', 'email', 'personal_loan', 'email', 'aaaaaaaa-0000-4000-a000-000000000006');
insert into public.submission_drafts (submission_id, email_subject) values
  ('cccccccc-0000-4000-a000-00000000000a', 'edited after v1');
insert into public.submission_versions (id, submission_id, version_number, email_subject, created_by) values
  ('dddddddd-0000-4000-a000-00000000000a', 'cccccccc-0000-4000-a000-00000000000a', 1, 'Loans from $199/mo', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('dddddddd-0000-4000-a000-00000000000b', 'cccccccc-0000-4000-a000-00000000000b', 1, 'Guaranteed approval', 'aaaaaaaa-0000-4000-a000-000000000006');
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-00000000000a'
  where id = 'cccccccc-0000-4000-a000-00000000000a';
update public.submissions set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-00000000000b'
  where id = 'cccccccc-0000-4000-a000-00000000000b';
insert into public.flags (id, submission_id, rule_id, explanation, source) values
  ('eeeeeeee-0000-4000-a000-000000000001', 'cccccccc-0000-4000-a000-00000000000a', 'REGZ_TRIGGER_TERM_NO_APR', 'Payment stated without APR', 'rule'),
  ('eeeeeeee-0000-4000-a000-000000000002', 'cccccccc-0000-4000-a000-00000000000a', 'UDAAP_MISLEADING_CLAIM', 'Implies everyone qualifies', 'ai'),
  ('eeeeeeee-0000-4000-a000-00000000000b', 'cccccccc-0000-4000-a000-00000000000b', 'UDAAP_GUARANTEED_APPROVAL', 'Guaranteed approval', 'rule');

-- ---------------------------------------------------------------------------
-- Risk score formula: clamp(4*high + 2*medium + 1*low + 1 if affiliate, 1, 10)
-- ---------------------------------------------------------------------------
select is(public.compute_risk_score(0, 0, 0, false), 1::smallint, 'risk score: no flags, internal -> floor of 1');
select is(public.compute_risk_score(0, 0, 0, true),  1::smallint, 'risk score: no flags, affiliate -> 1');
select is(public.compute_risk_score(1, 1, 1, false), 7::smallint, 'risk score: one high + one medium + one low -> 7');
select is(public.compute_risk_score(0, 1, 2, true),  5::smallint, 'risk score: medium + two lows in an affiliate workspace -> 5');
select is(public.compute_risk_score(3, 0, 0, true), 10::smallint, 'risk score: clamped to 10');

-- ---------------------------------------------------------------------------
-- Affiliate user A: can read and discuss flags, cannot decide anything
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000005","role":"authenticated"}', true);
set local role authenticated;

update public.flags set status = 'dismissed', dismiss_reason = 'nope'
  where id = 'eeeeeeee-0000-4000-a000-000000000001';
select is(
  (select status from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001'),
  'open'::public.flag_status,
  'affiliate user cannot change a flag''s status'
);
select throws_ok(
  $$insert into public.flags (submission_id, rule_id, explanation, source, created_by)
    values ('cccccccc-0000-4000-a000-00000000000a', 'X', 'y', 'manual', 'aaaaaaaa-0000-4000-a000-000000000005')$$,
  '42501', null,
  'affiliate user cannot add flags'
);
select lives_ok(
  $$insert into public.flag_comments (flag_id, author_id, body)
    values ('eeeeeeee-0000-4000-a000-000000000001', 'aaaaaaaa-0000-4000-a000-000000000005', 'Added the APR in the footer.')$$,
  'affiliate user can reply in the thread of a flag on their submission'
);
select throws_ok(
  $$insert into public.flag_comments (flag_id, author_id, body)
    values ('eeeeeeee-0000-4000-a000-00000000000b', 'aaaaaaaa-0000-4000-a000-000000000005', 'hi')$$,
  '42501', null,
  'affiliate user cannot comment on another affiliate''s flag'
);
select throws_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-00000000000a', 'dddddddd-0000-4000-a000-00000000000a', 'approved', 'aaaaaaaa-0000-4000-a000-000000000005')$$,
  '42501', null,
  'affiliate user cannot record a review decision'
);
select throws_ok(
  $$update public.submissions set status = 'approved' where id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  '23514', null,
  'affiliate user cannot approve by changing the status directly'
);
select throws_ok(
  $$update public.submissions set risk_score = 1 where id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  '42501', null,
  'affiliate user cannot lower the risk score'
);
select throws_ok(
  $$select public.refresh_risk_score('cccccccc-0000-4000-a000-00000000000a', '{}'::jsonb)$$,
  '42501', null,
  'affiliate user cannot recompute the risk score'
);

-- ---------------------------------------------------------------------------
-- Compliance reviewer: flag status, risk score, decisions
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select is(
  public.refresh_risk_score(
    'cccccccc-0000-4000-a000-00000000000a',
    '{"REGZ_TRIGGER_TERM_NO_APR":"high","UDAAP_MISLEADING_CLAIM":"medium"}'::jsonb
  ),
  7::smallint,
  'refresh_risk_score: open high + open medium in an affiliate workspace -> 7'
);
select is(
  (select risk_score from public.submissions where id = 'cccccccc-0000-4000-a000-00000000000a'),
  7::smallint,
  'refresh_risk_score stores the score on the submission'
);
select throws_ok(
  $$select public.refresh_risk_score('cccccccc-0000-4000-a000-00000000000a', '{"REGZ_TRIGGER_TERM_NO_APR":"high"}'::jsonb)$$,
  '22023', null,
  'refresh_risk_score refuses a catalog missing a flagged rule'
);

update public.flags set status = 'confirmed' where id = 'eeeeeeee-0000-4000-a000-000000000001';
select results_eq(
  $$select status::text, reviewed_by from public.flags where id = 'eeeeeeee-0000-4000-a000-000000000001'$$,
  $$values ('confirmed', 'aaaaaaaa-0000-4000-a000-000000000001'::uuid)$$,
  'compliance reviewer can confirm a flag and is recorded as its reviewer'
);
select throws_ok(
  $$update public.flags set status = 'dismissed' where id = 'eeeeeeee-0000-4000-a000-000000000002'$$,
  '23514', null,
  'dismissing a flag requires a reason'
);
select throws_ok(
  $$update public.flags set status = 'outdated' where id = 'eeeeeeee-0000-4000-a000-000000000002'$$,
  '42501', null,
  'only the system marks flags outdated'
);
select throws_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-00000000000a', 'dddddddd-0000-4000-a000-00000000000a', 'approved', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  '23514', null,
  'approval is blocked while flags are open or confirmed'
);
select throws_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-00000000000b', 'dddddddd-0000-4000-a000-00000000000b', 'changes_requested', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  '23514', null,
  'requesting changes requires at least one confirmed flag'
);
select lives_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-00000000000a', 'dddddddd-0000-4000-a000-00000000000a', 'changes_requested', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  'reviewer requests changes on a submission with a confirmed flag'
);
select results_eq(
  $$select s.status::text, d.email_subject
    from public.submissions s join public.submission_drafts d on d.submission_id = s.id
    where s.id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  $$values ('changes_requested', 'Loans from $199/mo')$$,
  'requesting changes updates the status and refills the draft from the decided version'
);

-- ---------------------------------------------------------------------------
-- Affiliate resubmits v2; reviewer closes the flags and approves
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000005","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.submission_versions (id, submission_id, version_number, email_subject, created_by)
      values ('dddddddd-0000-4000-a000-0000000000a2', 'cccccccc-0000-4000-a000-00000000000a', 2,
              'Loans from $199/mo, 9.99% APR', 'aaaaaaaa-0000-4000-a000-000000000005');
    update public.submissions
      set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-0000000000a2'
      where id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  'submitter resubmits a new version after changes are requested'
);
select throws_ok(
  $$update public.submissions set status = 'draft' where id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  '23514', null,
  'status changes outside the lifecycle are rejected'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000001","role":"authenticated"}', true);
set local role authenticated;

update public.flags set status = 'resolved' where id = 'eeeeeeee-0000-4000-a000-000000000001';
update public.flags set status = 'dismissed', dismiss_reason = 'Context makes this clear'
  where id = 'eeeeeeee-0000-4000-a000-000000000002';
select is(
  public.refresh_risk_score(
    'cccccccc-0000-4000-a000-00000000000a',
    '{"REGZ_TRIGGER_TERM_NO_APR":"high","UDAAP_MISLEADING_CLAIM":"medium"}'::jsonb
  ),
  1::smallint,
  'closed flags no longer count toward the risk score (affiliate floor of 1)'
);
select lives_ok(
  $$insert into public.review_decisions (submission_id, version_id, decision, decided_by)
    values ('cccccccc-0000-4000-a000-00000000000a', 'dddddddd-0000-4000-a000-0000000000a2', 'approved', 'aaaaaaaa-0000-4000-a000-000000000001')$$,
  'reviewer approves once every flag is closed'
);
select results_eq(
  $$select status::text, approved_version_id from public.submissions where id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  $$values ('approved', 'dddddddd-0000-4000-a000-0000000000a2'::uuid)$$,
  'approval sets the status and the approved version'
);

reset role;
select throws_ok(
  $$delete from public.submissions where id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  '42501', null,
  'submitted work cannot be deleted, even by the service role'
);

select * from finish();
rollback;
