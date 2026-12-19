-- ClearPath Adboard: enums, tables, constraints, foreign keys, indexes.
-- Source of truth: DATA_MODEL.md (§1 enums, §2–§6 tables, §10 integrity, §11 indexes).
-- Drift-monitoring tables/columns (DATA_MODEL.md §12) are intentionally not created.

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------

create type public.user_role as enum (
  'compliance_reviewer', 'compliance_manager', 'marketer', 'affiliate_manager', 'affiliate_user'
);
create type public.workspace_kind as enum ('internal', 'affiliate');
create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');
create type public.content_type as enum ('url', 'rich_text', 'email', 'pdf', 'image');
create type public.product as enum ('personal_loan', 'credit_card', 'mortgage_prequal');
create type public.channel as enum (
  'web', 'social', 'email', 'sms', 'display_ad', 'search_ad', 'video', 'print', 'other'
);
create type public.submission_status as enum (
  'draft', 'in_review', 'changes_requested', 'approved', 'rejected', 'withdrawn'
);
create type public.check_scope as enum ('draft', 'version');
create type public.check_stage as enum ('rules', 'ai');
create type public.check_status as enum ('pending', 'running', 'done', 'failed');
create type public.flag_source as enum ('rule', 'ai', 'manual');
create type public.flag_status as enum ('open', 'confirmed', 'dismissed', 'resolved', 'outdated');
create type public.match_kind as enum ('new', 'carried');
create type public.review_decision as enum ('approved', 'changes_requested', 'rejected');
create type public.notification_type as enum (
  'assigned', 'changes_requested', 'approved', 'rejected', 'comment', 'invited'
);
create type public.actor_kind as enum ('user', 'system');

-- ---------------------------------------------------------------------------
-- 2. People and access
-- ---------------------------------------------------------------------------

create table public.profiles (
  id         uuid primary key references auth.users (id),
  email      text not null unique,
  full_name  text,
  role       public.user_role not null,
  created_at timestamptz not null default now()
);

create table public.workspaces (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (btrim(name) <> ''),
  kind       public.workspace_kind not null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
-- Exactly one internal (ClearPath) workspace.
create unique index workspaces_single_internal on public.workspaces (kind) where kind = 'internal';

create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  email        text not null check (btrim(email) <> ''),
  role         public.user_role not null,
  workspace_id uuid references public.workspaces (id),
  invited_by   uuid not null references public.profiles (id),
  status       public.invitation_status not null default 'pending',
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  -- An affiliate user always lands in an affiliate workspace.
  constraint invitations_affiliate_user_needs_workspace
    check (role <> 'affiliate_user' or workspace_id is not null)
);
-- At most one pending invitation per email address.
create unique index invitations_one_pending_per_email
  on public.invitations (lower(email)) where status = 'pending';

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  added_by     uuid references public.profiles (id),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_id on public.workspace_members (user_id);

-- ---------------------------------------------------------------------------
-- 3. Organization
-- ---------------------------------------------------------------------------

create table public.folders (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  parent_id    uuid,
  name         text not null check (btrim(name) <> ''),
  created_by   uuid references public.profiles (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Target for same-workspace composite foreign keys.
  unique (id, workspace_id),
  check (parent_id is null or parent_id <> id),
  -- A folder's parent must be in the same workspace. Deleting a folder deletes its subfolders.
  foreign key (parent_id, workspace_id) references public.folders (id, workspace_id) on delete cascade
);
create index folders_workspace_parent on public.folders (workspace_id, parent_id);

-- ---------------------------------------------------------------------------
-- 4. Submissions and content
-- ---------------------------------------------------------------------------

create table public.submissions (
  id                  uuid primary key default gen_random_uuid(),
  workspace_id        uuid not null references public.workspaces (id),
  folder_id           uuid,
  title               text not null check (btrim(title) <> ''),
  content_type        public.content_type not null,
  product             public.product not null,
  channel             public.channel not null,
  status              public.submission_status not null default 'draft',
  risk_score          smallint check (risk_score between 1 and 10),
  current_version_id  uuid,
  approved_version_id uuid,
  assignee_id         uuid references public.profiles (id),
  submitted_by        uuid not null references public.profiles (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- The folder must be in the same workspace. Deleting the folder moves the submission to the root.
  foreign key (folder_id, workspace_id)
    references public.folders (id, workspace_id) on delete set null (folder_id)
);
create index submissions_workspace_status on public.submissions (workspace_id, status);
create index submissions_assignee_status on public.submissions (assignee_id, status);
create index submissions_queue on public.submissions (status, risk_score desc, created_at);
create index submissions_folder on public.submissions (folder_id);

create table public.submission_drafts (
  submission_id uuid primary key references public.submissions (id) on delete cascade,
  rich_text     jsonb,
  email_subject text,
  email_html    text,
  source_url    text,
  file_path     text,
  file_name     text,
  file_mime     text,
  file_size     integer check (file_size >= 0),
  updated_at    timestamptz not null default now()
);

create table public.submission_versions (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.submissions (id) on delete cascade,
  version_number integer not null check (version_number > 0),
  rich_text      jsonb,
  email_subject  text,
  email_html     text,
  source_url     text,
  file_path      text,
  file_name      text,
  file_mime      text,
  file_size      integer check (file_size >= 0),
  extracted_text text,
  position_map   jsonb,
  submit_note    text,
  created_by     uuid references public.profiles (id),
  created_at     timestamptz not null default now(),
  -- Also serves the (submission_id, version_number) index.
  unique (submission_id, version_number),
  -- Target for "version belongs to this submission" composite foreign keys.
  unique (id, submission_id)
);

-- Versions referenced from a submission must belong to that submission.
alter table public.submissions
  add constraint submissions_current_version_fk
    foreign key (current_version_id, id) references public.submission_versions (id, submission_id),
  add constraint submissions_approved_version_fk
    foreign key (approved_version_id, id) references public.submission_versions (id, submission_id);

-- ---------------------------------------------------------------------------
-- 5. Checks and flags
-- ---------------------------------------------------------------------------

create table public.check_runs (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.submissions (id) on delete cascade,
  version_id     uuid,
  scope          public.check_scope not null,
  stage          public.check_stage not null,
  status         public.check_status not null default 'pending',
  attempt        smallint not null default 1 check (attempt between 1 and 3),
  error          text,
  model          text,
  prompt_version text,
  draft_result   jsonb,
  started_at     timestamptz,
  finished_at    timestamptz,
  created_at     timestamptz not null default now(),
  foreign key (version_id, submission_id)
    references public.submission_versions (id, submission_id) on delete cascade,
  -- Draft checks have no version; version checks always do.
  constraint check_runs_scope_version check ((scope = 'draft') = (version_id is null)),
  -- Only draft checks keep results inline (version checks write real flags).
  constraint check_runs_draft_result_scope check (scope = 'draft' or draft_result is null)
);
create index check_runs_submission_scope_status on public.check_runs (submission_id, scope, status);

create table public.flags (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.submissions (id) on delete cascade,
  rule_id        text not null check (btrim(rule_id) <> ''),
  explanation    text not null,
  suggested_fix  text,
  source         public.flag_source not null,
  status         public.flag_status not null default 'open',
  dismiss_reason text,
  reviewed_by    uuid references public.profiles (id),
  reviewed_at    timestamptz,
  created_by     uuid references public.profiles (id),
  created_at     timestamptz not null default now(),
  constraint flags_dismiss_reason_required
    check (status <> 'dismissed' or (dismiss_reason is not null and btrim(dismiss_reason) <> '')),
  constraint flags_manual_has_creator check (source <> 'manual' or created_by is not null)
);
create index flags_submission_status on public.flags (submission_id, status);

create table public.flag_occurrences (
  flag_id     uuid not null references public.flags (id) on delete cascade,
  version_id  uuid not null references public.submission_versions (id) on delete cascade,
  quoted_text text,
  location    jsonb,
  match_kind  public.match_kind not null,
  primary key (flag_id, version_id)
);
create index flag_occurrences_version on public.flag_occurrences (version_id);

create table public.flag_comments (
  id         uuid primary key default gen_random_uuid(),
  flag_id    uuid not null references public.flags (id) on delete cascade,
  author_id  uuid not null references public.profiles (id),
  body       text not null check (btrim(body) <> ''),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index flag_comments_flag_created on public.flag_comments (flag_id, created_at);

-- ---------------------------------------------------------------------------
-- 6. Decisions, notifications, audit
-- ---------------------------------------------------------------------------

create table public.review_decisions (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  version_id    uuid not null,
  decision      public.review_decision not null,
  note          text,
  decided_by    uuid not null references public.profiles (id),
  decided_at    timestamptz not null default now(),
  -- A rejection always says why.
  constraint review_decisions_reject_has_reason
    check (decision <> 'rejected' or (note is not null and btrim(note) <> '')),
  foreign key (version_id, submission_id) references public.submission_versions (id, submission_id)
);
create index review_decisions_submission on public.review_decisions (submission_id, decided_at);

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  type          public.notification_type not null,
  submission_id uuid references public.submissions (id) on delete cascade,
  flag_id       uuid references public.flags (id) on delete cascade,
  actor_id      uuid references public.profiles (id),
  payload       jsonb not null default '{}'::jsonb,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index notifications_user_read_created on public.notifications (user_id, read_at, created_at desc);

-- Append-only (see the integrity migration). Entity ids are plain uuids, not foreign keys,
-- so history survives deleted drafts.
create table public.audit_events (
  id            bigint generated always as identity primary key,
  occurred_at   timestamptz not null default now(),
  actor_id      uuid references public.profiles (id),
  actor_kind    public.actor_kind not null,
  action        text not null check (btrim(action) <> ''),
  workspace_id  uuid,
  submission_id uuid,
  version_id    uuid,
  flag_id       uuid,
  before        jsonb,
  after         jsonb,
  metadata      jsonb,
  constraint audit_events_user_has_actor check (actor_kind = 'system' or actor_id is not null)
);
create index audit_events_submission_occurred on public.audit_events (submission_id, occurred_at);
create index audit_events_workspace_occurred on public.audit_events (workspace_id, occurred_at);
