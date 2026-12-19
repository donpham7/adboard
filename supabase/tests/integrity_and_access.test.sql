-- Integrity rules (DATA_MODEL.md §10), invitations (§2) and file storage (§9).
-- Runs in a transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ---------------------------------------------------------------------------
-- Fixture
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mgr@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000003', 'mkt@t.test',  'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000004', 'am@t.test',   'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'authenticated', 'authenticated', now()),
  ('aaaaaaaa-0000-4000-a000-000000000006', 'affb@t.test', 'authenticated', 'authenticated', now());
insert into public.profiles (id, email, role) values
  ('aaaaaaaa-0000-4000-a000-000000000002', 'mgr@t.test',  'compliance_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000003', 'mkt@t.test',  'marketer'),
  ('aaaaaaaa-0000-4000-a000-000000000004', 'am@t.test',   'affiliate_manager'),
  ('aaaaaaaa-0000-4000-a000-000000000005', 'affa@t.test', 'affiliate_user'),
  ('aaaaaaaa-0000-4000-a000-000000000006', 'affb@t.test', 'affiliate_user');
insert into public.workspaces (id, name, kind) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'Affiliate A', 'affiliate'),
  ('bbbbbbbb-0000-4000-a000-00000000000b', 'Affiliate B', 'affiliate');
insert into public.workspace_members (workspace_id, user_id) values
  ('bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('bbbbbbbb-0000-4000-a000-00000000000b', 'aaaaaaaa-0000-4000-a000-000000000006');
insert into public.folders (id, workspace_id, parent_id, name) values
  ('ffffffff-0000-4000-a000-0000000000a1', 'bbbbbbbb-0000-4000-a000-00000000000a', null, 'Q1 campaigns'),
  ('ffffffff-0000-4000-a000-0000000000a2', 'bbbbbbbb-0000-4000-a000-00000000000a', 'ffffffff-0000-4000-a000-0000000000a1', 'Email'),
  ('ffffffff-0000-4000-a000-0000000000b1', 'bbbbbbbb-0000-4000-a000-00000000000b', null, 'B folder');
insert into public.submissions (id, workspace_id, title, content_type, product, channel, submitted_by) values
  ('cccccccc-0000-4000-a000-00000000000a', 'bbbbbbbb-0000-4000-a000-00000000000a', 'A banner', 'image', 'credit_card', 'display_ad', 'aaaaaaaa-0000-4000-a000-000000000005'),
  ('cccccccc-0000-4000-a000-00000000000b', 'bbbbbbbb-0000-4000-a000-00000000000b', 'B banner', 'image', 'credit_card', 'display_ad', 'aaaaaaaa-0000-4000-a000-000000000006');
insert into public.submission_versions (id, submission_id, version_number, file_path, file_name, created_by) values
  ('dddddddd-0000-4000-a000-00000000000a', 'cccccccc-0000-4000-a000-00000000000a', 1,
   'bbbbbbbb-0000-4000-a000-00000000000a/cccccccc-0000-4000-a000-00000000000a/dddddddd-0000-4000-a000-00000000000a/banner.png',
   'banner.png', 'aaaaaaaa-0000-4000-a000-000000000005');
insert into public.audit_events (actor_kind, action, workspace_id) values ('system', 'check.started', 'bbbbbbbb-0000-4000-a000-00000000000a');
insert into storage.objects (bucket_id, name) values
  ('submission-files', 'bbbbbbbb-0000-4000-a000-00000000000a/cccccccc-0000-4000-a000-00000000000a/draft/banner.png'),
  ('submission-files', 'bbbbbbbb-0000-4000-a000-00000000000a/cccccccc-0000-4000-a000-00000000000a/dddddddd-0000-4000-a000-00000000000a/banner.png'),
  ('submission-files', 'bbbbbbbb-0000-4000-a000-00000000000b/cccccccc-0000-4000-a000-00000000000b/draft/banner.png');

-- ---------------------------------------------------------------------------
-- Append-only audit log (applies even to the database owner)
-- ---------------------------------------------------------------------------
select throws_ok('update public.audit_events set action = $$tampered$$', '42501', null,
  'audit_events rejects UPDATE');
select throws_ok('delete from public.audit_events', '42501', null,
  'audit_events rejects DELETE');
select throws_ok('truncate public.audit_events', '42501', null,
  'audit_events rejects TRUNCATE');

-- ---------------------------------------------------------------------------
-- Version immutability
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.submission_versions set file_name = 'other.png' where id = 'dddddddd-0000-4000-a000-00000000000a'$$,
  '42501', null,
  'version content cannot change'
);
select lives_ok(
  $$update public.submission_versions set extracted_text = 'Apply now' where id = 'dddddddd-0000-4000-a000-00000000000a'$$,
  'extracted_text can be set once after the version is created'
);
select throws_ok(
  $$update public.submission_versions set extracted_text = 'Changed' where id = 'dddddddd-0000-4000-a000-00000000000a'$$,
  '42501', null,
  'extracted_text cannot be changed once set'
);
select throws_ok(
  $$insert into public.submission_versions (submission_id, version_number) values ('cccccccc-0000-4000-a000-00000000000a', 1)$$,
  '23505', null,
  'version numbers are unique per submission'
);

-- ---------------------------------------------------------------------------
-- Folders and same-workspace rules
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.folders (workspace_id, parent_id, name)
    values ('bbbbbbbb-0000-4000-a000-00000000000b', 'ffffffff-0000-4000-a000-0000000000a1', 'cross')$$,
  '23503', null,
  'a folder''s parent must be in the same workspace'
);
select throws_ok(
  $$update public.folders set parent_id = 'ffffffff-0000-4000-a000-0000000000a2' where id = 'ffffffff-0000-4000-a000-0000000000a1'$$,
  '23514', null,
  'a folder cannot be moved inside its own subfolder'
);
select throws_ok(
  $$update public.submissions set folder_id = 'ffffffff-0000-4000-a000-0000000000b1' where id = 'cccccccc-0000-4000-a000-00000000000a'$$,
  '23503', null,
  'a submission''s folder must be in the same workspace'
);
select throws_ok(
  $$insert into public.workspaces (name, kind) values ('Second internal', 'internal'), ('Third internal', 'internal')$$,
  '23505', null,
  'there is only one internal workspace'
);

-- ---------------------------------------------------------------------------
-- Who can invite
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$insert into public.invitations (email, role, invited_by)
    values ('new.reviewer@t.test', 'compliance_reviewer', 'aaaaaaaa-0000-4000-a000-000000000002')$$,
  'compliance manager can invite internal staff'
);
select throws_ok(
  $$insert into public.invitations (email, role, workspace_id, invited_by)
    values ('p@t.test', 'affiliate_user', 'bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000002')$$,
  '42501', null,
  'compliance manager does not invite affiliate users'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$insert into public.invitations (email, role, workspace_id, invited_by)
    values ('Partner.New@T.test', 'affiliate_user', 'bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000004')$$,
  'affiliate manager can invite an affiliate user into an affiliate workspace'
);
select throws_ok(
  $$insert into public.invitations (email, role, invited_by)
    values ('m@t.test', 'marketer', 'aaaaaaaa-0000-4000-a000-000000000004')$$,
  '42501', null,
  'affiliate manager cannot invite internal staff'
);

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-a000-000000000005","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.invitations (email, role, workspace_id, invited_by)
    values ('friend@t.test', 'affiliate_user', 'bbbbbbbb-0000-4000-a000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000005')$$,
  '42501', null,
  'affiliate users cannot invite anyone'
);
select throws_ok(
  $$update public.profiles set role = 'compliance_manager' where id = 'aaaaaaaa-0000-4000-a000-000000000005'$$,
  '42501', null,
  'users cannot change their own role'
);

-- ---------------------------------------------------------------------------
-- File storage mirrors workspace visibility (affiliate user A)
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from storage.objects where bucket_id = 'submission-files'),
  2,
  'affiliate user sees only files of submissions in their workspace'
);
select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('submission-files', 'bbbbbbbb-0000-4000-a000-00000000000a/cccccccc-0000-4000-a000-00000000000a/draft/v2.png')$$,
  'affiliate user can upload a draft file for their own submission'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('submission-files', 'bbbbbbbb-0000-4000-a000-00000000000b/cccccccc-0000-4000-a000-00000000000b/draft/x.png')$$,
  '42501', null,
  'affiliate user cannot upload into another affiliate''s submission'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('submission-files', 'bbbbbbbb-0000-4000-a000-00000000000a/cccccccc-0000-4000-a000-00000000000b/draft/x.png')$$,
  '42501', null,
  'a path must pair a submission with its own workspace'
);
reset role;

-- ---------------------------------------------------------------------------
-- Invitation acceptance: confirming the invited auth user creates profile + membership
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values ('aaaaaaaa-0000-4000-a000-0000000000f1', 'partner.new@t.test', 'authenticated', 'authenticated',
        '{"full_name":"New Partner"}');
select is_empty(
  $$select 1 from public.profiles where id = 'aaaaaaaa-0000-4000-a000-0000000000f1'$$,
  'an invited user has no profile until they accept'
);
update auth.users set email_confirmed_at = now() where id = 'aaaaaaaa-0000-4000-a000-0000000000f1';
select results_eq(
  $$select p.role::text, p.full_name, m.workspace_id, i.status::text
    from public.profiles p
    join public.workspace_members m on m.user_id = p.id
    join public.invitations i on lower(i.email) = p.email
    where p.id = 'aaaaaaaa-0000-4000-a000-0000000000f1'$$,
  $$values ('affiliate_user', 'New Partner', 'bbbbbbbb-0000-4000-a000-00000000000a'::uuid, 'accepted')$$,
  'accepting an invitation creates the profile with the invited role and joins the workspace'
);
select isnt_empty(
  $$select 1 from public.audit_events where action = 'user.joined' and actor_id = 'aaaaaaaa-0000-4000-a000-0000000000f1'$$,
  'accepting an invitation is recorded in the audit log'
);

select * from finish();
rollback;
