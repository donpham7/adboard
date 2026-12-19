-- Rules and product terms: who reads and edits them, what a rule must contain, that rules are
-- never deleted, that flags point at a real rule, and that the risk score reads severity
-- from rules. Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000f01', 'rules-mgr@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000f02', 'rules-rev@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000f03', 'rules-aff@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000f01', 'rules-mgr@t.test', 'compliance_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000f02', 'rules-rev@t.test', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000f03', 'rules-aff@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-000000000f00', 'Rules partner', 'affiliate');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-000000000f01', 'bbbbbbbb-0000-4000-a000-000000000f00', 'Scored', 'rich_text', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000000f03');
insert into public.submission_versions (id, submission_id, version_number, rich_text) values
  ('dddddddd-0000-4000-a000-000000000f01', 'cccccccc-0000-4000-a000-000000000f01', 1, '{"type":"doc"}');
update public.submissions
  set status = 'in_review', current_version_id = 'dddddddd-0000-4000-a000-000000000f01'
  where id = 'cccccccc-0000-4000-a000-000000000f01';

-- ---------------------------------------------------------------------------
-- Starter set
-- ---------------------------------------------------------------------------
select ok(
  (select count(*) from public.rules where active) >= 12,
  'the starter rules are installed and switched on'
);
select is(
  (select count(*)::int from public.product_terms),
  3,
  'every product has terms'
);

-- ---------------------------------------------------------------------------
-- Partner user: reads, can't edit
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000f03","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select title from public.rules where id = 'UDAAP_GUARANTEED_APPROVAL'),
  'Promises guaranteed approval',
  'a partner user can read rules (flags show their titles)'
);
select is_empty(
  $$update public.rules set severity = 'low' where id = 'UDAAP_GUARANTEED_APPROVAL' returning id$$,
  'a partner user cannot edit a rule'
);
select throws_ok(
  $$insert into public.rules (id, title, regulation, description, severity, kind, params)
    values ('PARTNER_RULE', 'x', 'x', 'x', 'low', 'banned_phrase', '{"phrases":["x"]}')$$,
  '42501', null,
  'a partner user cannot add a rule'
);
select is_empty(
  $$update public.product_terms set terms = '{}' where product = 'personal_loan' returning product$$,
  'a partner user cannot edit product terms'
);

-- ---------------------------------------------------------------------------
-- Reviewer: reads, can't edit
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000f02","role":"authenticated"}', true);
set local role authenticated;

select is_empty(
  $$update public.rules set active = false where id = 'UDAAP_GUARANTEED_APPROVAL' returning id$$,
  'a compliance reviewer cannot switch a rule off'
);

-- ---------------------------------------------------------------------------
-- Manager: adds and edits; nobody deletes
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000f01","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.rules (id, title, regulation, description, severity, kind, params, channels)
    values ('UDAAP_RISK_FREE', 'Calls a loan risk-free', 'UDAAP', 'Loans carry cost and risk.',
            'medium', 'banned_phrase', '{"phrases":["risk-free","risk free"]}', '{social}')$$,
  'a compliance manager can add a rule'
);
select is(
  (select updated_by from public.rules where id = 'UDAAP_RISK_FREE'),
  'aaaaaaaa-0000-4000-a000-000000000f01'::uuid,
  'the rule records who added it'
);
select lives_ok(
  $$update public.rules set severity = 'low', active = false where id = 'UDAAP_RISK_FREE'$$,
  'a compliance manager can change severity and switch a rule off'
);
select throws_ok(
  $$update public.rules set kind = 'required_phrase' where id = 'UDAAP_RISK_FREE'$$,
  '42501', null,
  'a rule''s kind never changes'
);
select throws_ok(
  $$insert into public.rules (id, title, regulation, description, severity, kind, params)
    values ('BAD_TRIGGER', 'x', 'x', 'x', 'low', 'trigger_companion', '{"triggers":["{rate}"]}')$$,
  '23514', null,
  'a rule must have what its kind needs (a trigger rule needs companions and a window)'
);
select lives_ok(
  $$update public.product_terms
      set terms = jsonb_set(terms, '{amount,max}', '40000') where product = 'personal_loan'$$,
  'a compliance manager can edit product terms'
);
select throws_ok(
  $$delete from public.rules where id = 'UDAAP_RISK_FREE'$$,
  '42501', null,
  'rules cannot be deleted, only switched off'
);

-- ---------------------------------------------------------------------------
-- Flags point at a real rule; the risk score reads severity from rules
-- ---------------------------------------------------------------------------
reset role;

select throws_ok(
  $$insert into public.flags (submission_id, rule_id, explanation, source)
    values ('cccccccc-0000-4000-a000-000000000f01', 'NOT_A_RULE', 'x', 'rule')$$,
  '23503', null,
  'a flag must point at an existing rule'
);

insert into public.flags (submission_id, rule_id, explanation, source) values
  ('cccccccc-0000-4000-a000-000000000f01', 'UDAAP_GUARANTEED_APPROVAL', 'x', 'rule'),
  ('cccccccc-0000-4000-a000-000000000f01', 'FCRA_PREAPPROVED_ON_PREQUAL', 'x', 'rule');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000f02","role":"authenticated"}', true);
set local role authenticated;
select is(
  public.refresh_risk_score('cccccccc-0000-4000-a000-000000000f01'),
  7::smallint,
  'risk score uses each rule''s severity: high 4 + medium 2 + partner 1 = 7'
);

reset role;
update public.rules set severity = 'low' where id = 'UDAAP_GUARANTEED_APPROVAL';
select is(
  public.refresh_risk_score('cccccccc-0000-4000-a000-000000000f01'),
  4::smallint,
  'changing a rule''s severity changes the score on the next refresh'
);

select * from finish();
rollback;
