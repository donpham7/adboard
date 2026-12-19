-- Rule library (step 6): managers add rules, including from reviewers' "Something else" flags;
-- a rule's id and kind never change; reviewers can't edit rules. Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000001601', 'lib-mgr@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000001602', 'lib-rev@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000001601', 'lib-mgr@t.test', 'compliance_manager'),
  ('aaaaaaaa-0000-4000-a000-000000001602', 'lib-rev@t.test', 'compliance_reviewer');

-- Manager
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000001601","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.rules (id, title, regulation, description, severity, kind, params, source_flag_ids)
    values ('LIB_NO_CREDIT_CHECK', 'Promises no credit check', 'UDAAP', 'Everyone gets a credit check.',
            'high', 'banned_phrase', '{"phrases":["no credit check"]}',
            array['eeeeeeee-0000-4000-a000-000000001601']::uuid[])$$,
  'a compliance manager adds a rule and records the flags it came from'
);
select is(
  (select updated_by from public.rules where id = 'LIB_NO_CREDIT_CHECK'),
  'aaaaaaaa-0000-4000-a000-000000001601'::uuid,
  'the rule records who added it'
);
select is(
  (select cardinality(source_flag_ids) from public.rules where id = 'UDAAP_GUARANTEED_APPROVAL'),
  0,
  'starter rules come from no flags'
);
select throws_ok(
  $$update public.rules set kind = 'required_phrase' where id = 'LIB_NO_CREDIT_CHECK'$$,
  '42501', null,
  'a rule''s kind can''t change'
);
select throws_ok(
  $$update public.rules set id = 'LIB_RENAMED' where id = 'LIB_NO_CREDIT_CHECK'$$,
  '42501', null,
  'a rule''s id can''t change'
);
select lives_ok(
  $$update public.rules set title = 'Says no credit check', active = false where id = 'LIB_NO_CREDIT_CHECK'$$,
  'a manager renames a rule and switches it off'
);
select throws_ok(
  $$insert into public.rules (id, title, regulation, description, severity, kind, params)
    values ('LIB_BAD', 'Bad', 'UDAAP', 'x', 'low', 'trigger_companion', '{"triggers":["{rate}"],"companions":[],"window":20}')$$,
  '23514', null,
  'a "needs wording nearby" rule needs words to look for nearby'
);

-- Reviewer
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000001602","role":"authenticated"}', true);
select is_empty(
  $$update public.rules set active = true where id = 'LIB_NO_CREDIT_CHECK' returning id$$,
  'a reviewer cannot switch rules on or off'
);

select * from finish();
rollback;
