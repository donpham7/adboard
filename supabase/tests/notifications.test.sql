-- Notifications (step 11): each person reads only their own, can mark them shown, and can't
-- write or rewrite them; only in-app links are stored. Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000a01', 'n-rev@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000a02', 'n-aff@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, full_name, role) values
  ('aaaaaaaa-0000-4000-a000-000000000a01', 'n-rev@t.test', 'Priya Nair', 'compliance_reviewer'),
  ('aaaaaaaa-0000-4000-a000-000000000a02', 'n-aff@t.test', 'Sam Lee', 'affiliate_user');

-- The server (this connection, as the table owner) writes one for each person.
insert into public.notifications (id, user_id, title, body, url) values
  ('ffffffff-0000-4000-a000-000000000a01', 'aaaaaaaa-0000-4000-a000-000000000a01',
   'Assigned to you', 'Jo gave you “Holiday card email” to review.', '/submissions/x'),
  ('ffffffff-0000-4000-a000-000000000a02', 'aaaaaaaa-0000-4000-a000-000000000a02',
   'Changes requested', 'Priya Nair sent back “Holiday card email” with 2 issues to fix.', '/submissions/x');

-- ---------------------------------------------------------------------------
-- Only in-app links
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.notifications (user_id, title, body, url)
    values ('aaaaaaaa-0000-4000-a000-000000000a01', 'Hi', 'Hi', 'https://evil.example')$$,
  '23514', null, 'links to other sites are refused');
select throws_ok(
  $$insert into public.notifications (user_id, title, body, url)
    values ('aaaaaaaa-0000-4000-a000-000000000a01', 'Hi', 'Hi', '//evil.example')$$,
  '23514', null, 'protocol-relative links are refused');
select throws_ok(
  $$insert into public.notifications (user_id, title, body, url)
    values ('aaaaaaaa-0000-4000-a000-000000000a01', ' ', 'Hi', '/queue')$$,
  '23514', null, 'a blank title is refused');

-- ---------------------------------------------------------------------------
-- As the affiliate user
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000a02","role":"authenticated"}', true);
set local role authenticated;

select results_eq(
  'select id from public.notifications',
  $$values ('ffffffff-0000-4000-a000-000000000a02'::uuid)$$,
  'people see only their own notifications');

select throws_ok(
  $$insert into public.notifications (user_id, title, body, url)
    values ('aaaaaaaa-0000-4000-a000-000000000a02', 'Approved', 'Fake', '/queue')$$,
  '42501', null, 'signed-in users cannot create notifications');

select throws_ok(
  $$update public.notifications set title = 'Approved' where id = 'ffffffff-0000-4000-a000-000000000a02'$$,
  '42501', null, 'signed-in users cannot change the title');
select throws_ok(
  $$update public.notifications set url = '/settings' where id = 'ffffffff-0000-4000-a000-000000000a02'$$,
  '42501', null, 'signed-in users cannot change the link');

select lives_ok(
  $$update public.notifications set read_at = now() where id = 'ffffffff-0000-4000-a000-000000000a02'$$,
  'people can mark their own notification as shown');

-- Someone else's row is invisible to the update, so nothing changes.
update public.notifications set read_at = now() where id = 'ffffffff-0000-4000-a000-000000000a01';

select throws_ok(
  $$delete from public.notifications where id = 'ffffffff-0000-4000-a000-000000000a02'$$,
  '42501', null, 'signed-in users cannot delete notifications');

reset role;
select isnt(
  (select read_at from public.notifications where id = 'ffffffff-0000-4000-a000-000000000a02'),
  null, 'the shown time was saved');
select is(
  (select read_at from public.notifications where id = 'ffffffff-0000-4000-a000-000000000a01'),
  null, 'nobody can mark someone else''s notification as shown');
select is(
  (select title from public.notifications where id = 'ffffffff-0000-4000-a000-000000000a02'),
  'Changes requested', 'the text stays as the server wrote it');

select * from finish();
rollback;
