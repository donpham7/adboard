-- ClearPath Adboard: row-level security.
-- Visibility rules: DATA_MODEL.md §2 "Who sees what", ARCHITECTURE.md §8.
--
--   compliance_reviewer, compliance_manager  -> all workspaces
--   affiliate_manager                         -> all affiliate workspaces
--   marketer                                  -> the internal workspace + affiliate workspaces they are a member of
--   affiliate_user                            -> only affiliate workspaces they are a member of
--
-- Inside a visible workspace a user sees everything: folders, submissions, versions, flags,
-- comments, decisions and the submission audit history (no private notes).
-- Only compliance staff change flag status or record review decisions.
--
-- Helpers are SECURITY DEFINER with an empty search_path so policies can look up the caller's
-- role and memberships without recursing through RLS. They live in a `private` schema that is
-- not exposed through the Data API.

create schema private;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create function private.current_user_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid());
$$;

create function private.is_compliance()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    private.current_user_role() in ('compliance_reviewer', 'compliance_manager'),
    false
  );
$$;

create function private.can_see_workspace(p_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.workspaces w
    join public.profiles p on p.id = (select auth.uid())
    where w.id = p_workspace_id
      and (
        p.role in ('compliance_reviewer', 'compliance_manager')
        or (p.role = 'affiliate_manager' and w.kind = 'affiliate')
        or (p.role = 'marketer' and w.kind = 'internal')
        or (
          p.role in ('marketer', 'affiliate_user')
          and w.kind = 'affiliate'
          and exists (
            select 1 from public.workspace_members m
            where m.workspace_id = w.id and m.user_id = p.id
          )
        )
      )
  );
$$;

create function private.can_see_submission(p_submission_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select private.can_see_workspace(s.workspace_id)
     from public.submissions s where s.id = p_submission_id),
    false
  );
$$;

create function private.can_see_flag(p_flag_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select private.can_see_submission(f.submission_id)
     from public.flags f where f.id = p_flag_id),
    false
  );
$$;

-- The submitter-side working copy is editable while the submission is a draft or has changes requested.
create function private.can_edit_draft(p_submission_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select private.can_see_workspace(s.workspace_id)
            and s.status in ('draft', 'changes_requested')
     from public.submissions s where s.id = p_submission_id),
    false
  );
$$;

-- Profiles: internal staff see everyone; affiliate users see internal staff, themselves,
-- and people who share one of their workspaces.
create function private.can_see_profile(p_profile_id uuid, p_profile_role public.user_role)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when private.current_user_role() is null then false
    when p_profile_id = (select auth.uid()) then true
    when private.current_user_role() <> 'affiliate_user' then true
    when p_profile_role <> 'affiliate_user' then true
    else exists (
      select 1
      from public.workspace_members mine
      join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
      where mine.user_id = (select auth.uid()) and theirs.user_id = p_profile_id
    )
  end;
$$;

-- Who can invite (DATA_MODEL.md §2):
--   compliance_manager -> internal staff roles (optionally into a workspace)
--   affiliate_manager  -> affiliate_user into an affiliate workspace
create function private.can_invite(p_role public.user_role, p_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case private.current_user_role()
    when 'compliance_manager' then
      p_role in ('compliance_reviewer', 'compliance_manager', 'marketer', 'affiliate_manager')
    when 'affiliate_manager' then
      p_role = 'affiliate_user'
      and exists (
        select 1 from public.workspaces w where w.id = p_workspace_id and w.kind = 'affiliate'
      )
    else false
  end;
$$;

-- Adding/removing workspace members (e.g. adding a marketer to an affiliate workspace):
-- compliance managers anywhere, affiliate managers in affiliate workspaces.
create function private.can_manage_members(p_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case private.current_user_role()
    when 'compliance_manager' then true
    when 'affiliate_manager' then exists (
      select 1 from public.workspaces w where w.id = p_workspace_id and w.kind = 'affiliate'
    )
    else false
  end;
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------------
-- Every policy below targets `authenticated`; anonymous visitors get nothing.
revoke all on all tables in schema public from anon;
revoke truncate on all tables in schema public from authenticated;

-- Column-level update rights (everything else is read-only to signed-in users).
revoke update on public.profiles from authenticated;
grant update (full_name, role) on public.profiles to authenticated;

revoke update on public.invitations from authenticated;
grant update (status) on public.invitations to authenticated;

revoke update on public.workspaces from authenticated;
grant update (name) on public.workspaces to authenticated;

-- Extraction (extracted_text, position_map) is what the checks run on, so only the server
-- writes it; signed-in users never update versions.
revoke update on public.submission_versions from authenticated;

-- Check runs, audit events and notifications are written by the server (service role) only,
-- so users can't mark checks done or put fabricated actions in the audit trail.
revoke insert, update, delete on public.check_runs from authenticated;
revoke insert on public.audit_events from authenticated;
revoke insert, delete on public.notifications from authenticated;

revoke update on public.flags from authenticated;
grant update (status, dismiss_reason, explanation, suggested_fix) on public.flags to authenticated;

revoke update on public.flag_comments from authenticated;
grant update (body) on public.flag_comments to authenticated;

revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

revoke update, delete on public.audit_events from authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.invitations         enable row level security;
alter table public.workspaces          enable row level security;
alter table public.workspace_members   enable row level security;
alter table public.folders             enable row level security;
alter table public.submissions         enable row level security;
alter table public.submission_drafts   enable row level security;
alter table public.submission_versions enable row level security;
alter table public.check_runs          enable row level security;
alter table public.flags               enable row level security;
alter table public.flag_occurrences    enable row level security;
alter table public.flag_comments       enable row level security;
alter table public.review_decisions    enable row level security;
alter table public.notifications       enable row level security;
alter table public.audit_events        enable row level security;

-- ---------------------------------------------------------------------------
-- profiles (rows are created by the invitation-acceptance trigger, never by clients)
-- ---------------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (private.can_see_profile(id, role));

-- Users edit their own name; compliance managers can change roles (guarded by trigger).
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or private.current_user_role() = 'compliance_manager')
  with check (id = (select auth.uid()) or private.current_user_role() = 'compliance_manager');

-- ---------------------------------------------------------------------------
-- invitations
-- ---------------------------------------------------------------------------
create policy invitations_select on public.invitations for select to authenticated
  using (invited_by = (select auth.uid()) or private.can_invite(role, workspace_id));

create policy invitations_insert on public.invitations for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and status = 'pending'
    and accepted_at is null
    and private.can_invite(role, workspace_id)
  );

-- Revoking: only pending invitations, only to `revoked`.
create policy invitations_revoke on public.invitations for update to authenticated
  using (status = 'pending' and private.can_invite(role, workspace_id))
  with check (status = 'revoked');

-- ---------------------------------------------------------------------------
-- workspaces (the single internal workspace is seeded; new ones are affiliate partners)
-- ---------------------------------------------------------------------------
create policy workspaces_select on public.workspaces for select to authenticated
  using (private.can_see_workspace(id));

create policy workspaces_insert on public.workspaces for insert to authenticated
  with check (
    kind = 'affiliate'
    and created_by = (select auth.uid())
    and private.current_user_role() in ('compliance_manager', 'affiliate_manager')
  );

create policy workspaces_update on public.workspaces for update to authenticated
  using (
    kind = 'affiliate'
    and private.current_user_role() in ('compliance_manager', 'affiliate_manager')
  )
  with check (
    kind = 'affiliate'
    and private.current_user_role() in ('compliance_manager', 'affiliate_manager')
  );

-- ---------------------------------------------------------------------------
-- workspace_members
-- ---------------------------------------------------------------------------
create policy workspace_members_select on public.workspace_members for select to authenticated
  using (user_id = (select auth.uid()) or private.can_see_workspace(workspace_id));

create policy workspace_members_insert on public.workspace_members for insert to authenticated
  with check (added_by = (select auth.uid()) and private.can_manage_members(workspace_id));

create policy workspace_members_delete on public.workspace_members for delete to authenticated
  using (private.can_manage_members(workspace_id));

-- ---------------------------------------------------------------------------
-- folders (anyone who can see the workspace organizes it)
-- ---------------------------------------------------------------------------
create policy folders_select on public.folders for select to authenticated
  using (private.can_see_workspace(workspace_id));

create policy folders_insert on public.folders for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_see_workspace(workspace_id));

create policy folders_update on public.folders for update to authenticated
  using (private.can_see_workspace(workspace_id))
  with check (private.can_see_workspace(workspace_id));

create policy folders_delete on public.folders for delete to authenticated
  using (private.can_see_workspace(workspace_id));

-- ---------------------------------------------------------------------------
-- submissions (column/status rules are enforced by the submissions guard trigger)
-- ---------------------------------------------------------------------------
create policy submissions_select on public.submissions for select to authenticated
  using (private.can_see_workspace(workspace_id));

create policy submissions_insert on public.submissions for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and status = 'draft'
    and risk_score is null
    and assignee_id is null
    and current_version_id is null
    and approved_version_id is null
    and private.can_see_workspace(workspace_id)
  );

create policy submissions_update on public.submissions for update to authenticated
  using (private.can_see_workspace(workspace_id))
  with check (private.can_see_workspace(workspace_id));

-- Only drafts can be deleted, by their creator.
create policy submissions_delete on public.submissions for delete to authenticated
  using (status = 'draft' and submitted_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- submission_drafts
-- ---------------------------------------------------------------------------
create policy submission_drafts_select on public.submission_drafts for select to authenticated
  using (private.can_see_submission(submission_id));

create policy submission_drafts_insert on public.submission_drafts for insert to authenticated
  with check (private.can_edit_draft(submission_id));

create policy submission_drafts_update on public.submission_drafts for update to authenticated
  using (private.can_edit_draft(submission_id))
  with check (private.can_edit_draft(submission_id));

-- ---------------------------------------------------------------------------
-- submission_versions (immutability enforced by trigger)
-- ---------------------------------------------------------------------------
create policy submission_versions_select on public.submission_versions for select to authenticated
  using (private.can_see_submission(submission_id));

-- Extraction columns start empty; the server fills them in.
create policy submission_versions_insert on public.submission_versions for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and extracted_text is null
    and position_map is null
    and private.can_edit_draft(submission_id)
  );

-- ---------------------------------------------------------------------------
-- check_runs: read-only to users; the server pipeline writes them.
-- ---------------------------------------------------------------------------
create policy check_runs_select on public.check_runs for select to authenticated
  using (private.can_see_submission(submission_id));

-- ---------------------------------------------------------------------------
-- flags: everyone who sees the submission reads them; only compliance staff write.
-- Rule/AI flags are written by the server pipeline (service role).
-- ---------------------------------------------------------------------------
create policy flags_select on public.flags for select to authenticated
  using (private.can_see_submission(submission_id));

create policy flags_insert_manual on public.flags for insert to authenticated
  with check (
    private.is_compliance()
    and source = 'manual'
    and status = 'open'
    and created_by = (select auth.uid())
  );

create policy flags_update on public.flags for update to authenticated
  using (private.is_compliance())
  with check (private.is_compliance());

-- ---------------------------------------------------------------------------
-- flag_occurrences
-- ---------------------------------------------------------------------------
create policy flag_occurrences_select on public.flag_occurrences for select to authenticated
  using (private.can_see_flag(flag_id));

create policy flag_occurrences_insert on public.flag_occurrences for insert to authenticated
  with check (private.is_compliance());

-- ---------------------------------------------------------------------------
-- flag_comments: visible to everyone who sees the submission, affiliates included.
-- ---------------------------------------------------------------------------
create policy flag_comments_select on public.flag_comments for select to authenticated
  using (private.can_see_flag(flag_id));

create policy flag_comments_insert on public.flag_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_see_flag(flag_id));

create policy flag_comments_update on public.flag_comments for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- review_decisions: compliance staff record them (validated + applied by trigger).
-- ---------------------------------------------------------------------------
create policy review_decisions_select on public.review_decisions for select to authenticated
  using (private.can_see_submission(submission_id));

create policy review_decisions_insert on public.review_decisions for insert to authenticated
  with check (private.is_compliance() and decided_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- notifications: recipients read and mark them read; the server creates them.
-- ---------------------------------------------------------------------------
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- audit_events: compliance staff read everything; others read the history of
-- submissions in workspaces they can see. Only the server (and trusted triggers) append events.
-- ---------------------------------------------------------------------------
create policy audit_events_select on public.audit_events for select to authenticated
  using (
    private.is_compliance()
    or (submission_id is not null and private.can_see_workspace(workspace_id))
  );
