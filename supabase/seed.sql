-- ClearPath Adboard: base seed data (ARCHITECTURE.md §19). Loaded by `supabase db reset`.
--
-- LOCAL DEVELOPMENT ONLY. These accounts exist only in the local Supabase stack; never create
-- them in production. All five share the password:  localdev-password
--
--   Role                 Email                            Workspaces
--   compliance_manager   manager@clearpath.test           all
--   compliance_reviewer  reviewer@clearpath.test          all
--   marketer             marketer@clearpath.test          ClearPath Financial + The Frugal Ledger (member)
--   affiliate_manager    affiliates@clearpath.test        all affiliate workspaces
--   affiliate_user       partner@loancomparesite.test     LoanCompareSite (member)
--
-- No submissions are seeded: everything after this base data is created in the app.

-- ---------------------------------------------------------------------------
-- Auth users (email/password, already confirmed) + identities
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('localdev-password', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name), now(), now(),
  '', '', '', ''
from (values
  ('00000000-0000-4000-a000-000000000001'::uuid, 'manager@clearpath.test',       'Morgan Ellis'),
  ('00000000-0000-4000-a000-000000000002'::uuid, 'reviewer@clearpath.test',      'Priya Nair'),
  ('00000000-0000-4000-a000-000000000003'::uuid, 'marketer@clearpath.test',      'Daniel Okafor'),
  ('00000000-0000-4000-a000-000000000004'::uuid, 'affiliates@clearpath.test',    'Sofia Marquez'),
  ('00000000-0000-4000-a000-000000000005'::uuid, 'partner@loancomparesite.test', 'Jamie Chen')
) as u (id, email, full_name);

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  now(), now(), now()
from auth.users u
where u.id in (
  '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002',
  '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004',
  '00000000-0000-4000-a000-000000000005'
);

-- ---------------------------------------------------------------------------
-- Profiles. The first users are created directly (bootstrap); everyone after them joins
-- through an invitation, whose acceptance trigger creates the profile.
-- ---------------------------------------------------------------------------
insert into public.profiles (id, email, full_name, role) values
  ('00000000-0000-4000-a000-000000000001', 'manager@clearpath.test',       'Morgan Ellis',  'compliance_manager'),
  ('00000000-0000-4000-a000-000000000002', 'reviewer@clearpath.test',      'Priya Nair',    'compliance_reviewer'),
  ('00000000-0000-4000-a000-000000000003', 'marketer@clearpath.test',      'Daniel Okafor', 'marketer'),
  ('00000000-0000-4000-a000-000000000004', 'affiliates@clearpath.test',    'Sofia Marquez', 'affiliate_manager'),
  ('00000000-0000-4000-a000-000000000005', 'partner@loancomparesite.test', 'Jamie Chen',    'affiliate_user');

-- ---------------------------------------------------------------------------
-- Workspaces: the internal ClearPath workspace and three affiliate partners (fictional).
-- ---------------------------------------------------------------------------
insert into public.workspaces (id, name, kind, created_by) values
  ('10000000-0000-4000-a000-000000000001', 'ClearPath Financial', 'internal',  '00000000-0000-4000-a000-000000000001'),
  ('10000000-0000-4000-a000-000000000002', 'LoanCompareSite',     'affiliate', '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000003', 'RateRadar Reviews',   'affiliate', '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000004', 'The Frugal Ledger',   'affiliate', '00000000-0000-4000-a000-000000000004');

insert into public.workspace_members (workspace_id, user_id, added_by) values
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004');
