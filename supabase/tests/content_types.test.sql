-- Step 9: sending a web page, email, PDF or image. A draft must have what its type needs,
-- and a file-based version points at its own folder under the id the server chose.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000001901', 'ct-writer@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000001901', 'ct-writer@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-000000001901', 'CT Partner', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-000000001901', 'aaaaaaaa-0000-4000-a000-000000001901');

insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-000000001901', 'bbbbbbbb-0000-4000-a000-000000001901', 'Page', 'url', 'personal_loan', 'web', 'aaaaaaaa-0000-4000-a000-000000001901'),
  ('cccccccc-0000-4000-a000-000000001902', 'bbbbbbbb-0000-4000-a000-000000001901', 'Mail', 'email', 'credit_card', 'email', 'aaaaaaaa-0000-4000-a000-000000001901'),
  ('cccccccc-0000-4000-a000-000000001903', 'bbbbbbbb-0000-4000-a000-000000001901', 'Flyer', 'pdf', 'personal_loan', 'print', 'aaaaaaaa-0000-4000-a000-000000001901');
insert into public.submission_drafts (submission_id) values
  ('cccccccc-0000-4000-a000-000000001901'),
  ('cccccccc-0000-4000-a000-000000001902'),
  ('cccccccc-0000-4000-a000-000000001903');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000001901","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-000000001901')$$,
  '23514', 'the draft has no content yet',
  'a web page can''t be sent without its address'
);
select throws_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-000000001902')$$,
  '23514', 'the draft has no content yet',
  'an email can''t be sent without its HTML'
);
select throws_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-000000001903')$$,
  '23514', 'the draft has no content yet',
  'a PDF can''t be sent without its file'
);

update public.submission_drafts set source_url = 'https://example.com/loans'
  where submission_id = 'cccccccc-0000-4000-a000-000000001901';
select lives_ok(
  $$select public.submit_draft('cccccccc-0000-4000-a000-000000001901')$$,
  'a web page with its address can be sent'
);
select is(
  (select source_url from public.submission_versions where submission_id = 'cccccccc-0000-4000-a000-000000001901'),
  'https://example.com/loans',
  'the version keeps the address'
);

update public.submission_drafts
  set file_path = 'bbbbbbbb-0000-4000-a000-000000001901/cccccccc-0000-4000-a000-000000001903/draft/flyer.pdf',
      file_name = 'flyer.pdf', file_mime = 'application/pdf', file_size = 1234
  where submission_id = 'cccccccc-0000-4000-a000-000000001903';
select is(
  public.submit_draft('cccccccc-0000-4000-a000-000000001903', null, 'dddddddd-0000-4000-a000-000000001903'),
  'dddddddd-0000-4000-a000-000000001903'::uuid,
  'the version gets the id the server chose'
);
select is(
  (select file_path from public.submission_versions where id = 'dddddddd-0000-4000-a000-000000001903'),
  'bbbbbbbb-0000-4000-a000-000000001901/cccccccc-0000-4000-a000-000000001903/dddddddd-0000-4000-a000-000000001903/flyer.pdf',
  'a file-based version points at its own folder, not the draft''s'
);
select is(
  (select status::text from public.submissions where id = 'cccccccc-0000-4000-a000-000000001903'),
  'in_review',
  'it goes in for review'
);

reset role;
select * from finish();
rollback;
