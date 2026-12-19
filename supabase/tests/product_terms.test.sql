-- Product terms: everyone signed in reads them, only compliance managers change them, the
-- change records who made it, and nobody adds or removes a product's row from the app.
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000e01', 'terms-mgr@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000e02', 'terms-rev@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000e03', 'terms-mkt@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000e01', 'terms-mgr@t.test', 'compliance_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000e02', 'terms-rev@t.test', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000e03', 'terms-mkt@t.test', 'marketer');

-- ---------------------------------------------------------------------------
-- Visitors who aren't signed in see nothing
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$select * from public.product_terms$$,
  '42501', null,
  'someone not signed in cannot read product terms'
);
reset role;

-- ---------------------------------------------------------------------------
-- Marketer: reads, can't edit
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000e03","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::int from public.product_terms),
  3,
  'a marketer can read every product''s terms'
);
select is_empty(
  $$update public.product_terms set terms = '{}' where product = 'credit_card' returning product$$,
  'a marketer cannot edit product terms'
);

-- ---------------------------------------------------------------------------
-- Reviewer: reads, can't edit
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000e02","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select terms -> 'amount' ->> 'max' from public.product_terms where product = 'personal_loan'),
  '50000',
  'a compliance reviewer can read product terms'
);
select is_empty(
  $$update public.product_terms set terms = '{}' where product = 'personal_loan' returning product$$,
  'a compliance reviewer cannot edit product terms'
);

-- ---------------------------------------------------------------------------
-- Manager: edits terms only; the row records who and when
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000e01","role":"authenticated"}', true);
set local role authenticated;

select isnt_empty(
  $$update public.product_terms
      set terms = jsonb_set(terms, '{apr_ranges,0,max}', '9.5') where product = 'mortgage_prequal'
      returning product$$,
  'a compliance manager can edit product terms'
);
select is(
  (select terms -> 'apr_ranges' -> 0 ->> 'max' from public.product_terms where product = 'mortgage_prequal'),
  '9.5',
  'the new terms are saved'
);
select is(
  (select updated_by from public.product_terms where product = 'mortgage_prequal'),
  'aaaaaaaa-0000-4000-a000-000000000e01'::uuid,
  'the terms record who changed them'
);
select ok(
  (select updated_at > now() - interval '1 minute' from public.product_terms where product = 'mortgage_prequal'),
  'the terms record when they changed'
);
select throws_ok(
  $$update public.product_terms
      set updated_by = 'aaaaaaaa-0000-4000-a000-000000000e02' where product = 'mortgage_prequal'$$,
  '42501', null,
  'nobody can set who made a change by hand'
);
select throws_ok(
  $$update public.product_terms set terms = '[]' where product = 'mortgage_prequal'$$,
  '23514', null,
  'terms must be an object'
);
select throws_ok(
  $$insert into public.product_terms (product, terms) values ('personal_loan', '{}')$$,
  '42501', null,
  'a compliance manager cannot add a product''s terms'
);
select throws_ok(
  $$delete from public.product_terms where product = 'credit_card'$$,
  '42501', null,
  'a compliance manager cannot remove a product''s terms'
);

reset role;
select is(
  (select count(*)::int from public.product_terms),
  3,
  'every product still has terms'
);

select * from finish();
rollback;
