-- Claude step (step 7): one check run covers rules and Claude, with ai_status; a draft keeps
-- one check run; the "needs wording nearby" starter rules are now AI rules, and the app still
-- can't change a rule's kind. Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select hasnt_column('public', 'check_runs', 'stage', 'check runs no longer have a stage');
select has_column('public', 'check_runs', 'ai_status', 'check runs record how the Claude step went');

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000001701', 'cs-aff@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000001702', 'cs-mgr@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000001701', 'cs-aff@t.test', 'affiliate_user'),
  ('aaaaaaaa-0000-4000-a000-000000001702', 'cs-mgr@t.test', 'compliance_manager');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-000000001701', 'CS Partner', 'affiliate');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-000000001701', 'bbbbbbbb-0000-4000-a000-000000001701', 'Draft', 'rich_text',
   'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000001701');

insert into public.check_runs (submission_id, scope, status, ai_status)
  values ('cccccccc-0000-4000-a000-000000001701', 'draft', 'done', 'failed');
select throws_ok(
  $$insert into public.check_runs (submission_id, scope, status)
    values ('cccccccc-0000-4000-a000-000000001701', 'draft', 'done')$$,
  '23505', null,
  'a draft keeps a single check run'
);

select is(
  (select count(*)::int from public.rules where kind = 'trigger_companion'),
  0,
  'no rules are left checking for wording within N words'
);
select results_eq(
  $$select id, kind::text, params from public.rules
    where id in ('REGZ_TRIGGER_TERM_NO_APR', 'REGZ_CARD_TERM_NO_APR', 'REGZ_INTRO_RATE_NOT_LABELED') order by id$$,
  $$values ('REGZ_CARD_TERM_NO_APR', 'ai', '{}'::jsonb),
           ('REGZ_INTRO_RATE_NOT_LABELED', 'ai', '{}'::jsonb),
           ('REGZ_TRIGGER_TERM_NO_APR', 'ai', '{}'::jsonb)$$,
  'the three starter rules keep their ids and are now AI rules'
);
select ok(
  (select description not like '%nearby%' from public.rules where id = 'REGZ_TRIGGER_TERM_NO_APR'),
  'their wording asks for the APR shown clearly, not nearby'
);

-- A manager can add an AI rule, and still can't change a rule's kind.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000001702","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.rules (id, title, regulation, description, severity, kind, params)
    values ('CS_IMPLIED_APPROVAL', 'Hints everyone is approved', 'UDAAP',
            'Says or hints that everyone is approved, whatever their credit.', 'high', 'ai', '{}')$$,
  'a manager adds an AI rule with no words'
);
select throws_ok(
  $$update public.rules set kind = 'banned_phrase', params = '{"phrases":["x"]}' where id = 'REGZ_TRIGGER_TERM_NO_APR'$$,
  '42501', null,
  'the app still can''t change a rule''s kind'
);

select * from finish();
rollback;
