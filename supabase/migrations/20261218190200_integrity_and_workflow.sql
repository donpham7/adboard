-- ClearPath Adboard: integrity triggers, invitation acceptance, review decisions, risk score.
-- DATA_MODEL.md §2 (invitations), §4 (status transitions, version immutability), §5 (flag status rules),
-- §6 (decisions, append-only audit), §7 (risk score), §10 (integrity rules).
--
-- Guard triggers only restrict signed-in users (`current_user = 'authenticated'`). The server's
-- service role and SECURITY DEFINER workflow functions below are trusted.

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger folders_set_updated_at before update on public.folders
  for each row execute function private.set_updated_at();
create trigger submissions_set_updated_at before update on public.submissions
  for each row execute function private.set_updated_at();
create trigger submission_drafts_set_updated_at before update on public.submission_drafts
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- profiles: only compliance managers change roles; email and id are fixed.
-- ---------------------------------------------------------------------------
create function private.profiles_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     and new.role is distinct from old.role
     and private.current_user_role() is distinct from 'compliance_manager' then
    raise exception 'only a compliance manager can change roles' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function private.profiles_guard();

-- ---------------------------------------------------------------------------
-- folders: no cycles when nesting/moving.
-- ---------------------------------------------------------------------------
create function private.folders_prevent_cycle()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.parent_id is not null and exists (
    with recursive ancestors (id, parent_id) as (
      select f.id, f.parent_id from public.folders f where f.id = new.parent_id
      union
      select f.id, f.parent_id from public.folders f join ancestors a on f.id = a.parent_id
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception 'a folder cannot be moved inside itself' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger folders_prevent_cycle before insert or update of parent_id on public.folders
  for each row execute function private.folders_prevent_cycle();

-- ---------------------------------------------------------------------------
-- submissions: status transitions and protected columns (DATA_MODEL.md §4).
--   draft / changes_requested -> in_review  (submit, with a new current version)
--   any submitted status      -> withdrawn
--   in_review -> approved / changes_requested / rejected only by inserting a review_decisions row
-- risk_score is written only by public.refresh_risk_score(); assignee only by compliance staff.
-- ---------------------------------------------------------------------------
create function private.submissions_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if new.workspace_id is distinct from old.workspace_id
     or new.submitted_by is distinct from old.submitted_by
     or new.created_at is distinct from old.created_at then
    raise exception 'workspace, submitter and creation time cannot change' using errcode = '42501';
  end if;

  if new.content_type is distinct from old.content_type then
    raise exception 'content type cannot change' using errcode = '42501';
  end if;

  -- Product and channel decide which rules apply, so they are fixed once the work is in review
  -- (editable again only when changes are requested).
  if (new.product is distinct from old.product or new.channel is distinct from old.channel)
     and old.status not in ('draft', 'changes_requested') then
    raise exception 'product and channel can only change while editing' using errcode = '42501';
  end if;

  if new.risk_score is distinct from old.risk_score then
    raise exception 'risk_score is computed by refresh_risk_score()' using errcode = '42501';
  end if;

  if new.approved_version_id is distinct from old.approved_version_id then
    raise exception 'approved_version_id is set by recording an approval' using errcode = '42501';
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    if not private.is_compliance() then
      raise exception 'only compliance staff assign reviewers' using errcode = '42501';
    end if;
    if new.assignee_id is not null and not exists (
      select 1 from public.profiles p
      where p.id = new.assignee_id and p.role in ('compliance_reviewer', 'compliance_manager')
    ) then
      raise exception 'assignee must be a compliance reviewer or manager' using errcode = '23514';
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'in_review' and old.status in ('draft', 'changes_requested') then
      if new.current_version_id is null or new.current_version_id is not distinct from old.current_version_id then
        raise exception 'submitting requires a new version' using errcode = '23514';
      end if;
    elsif new.status = 'withdrawn' and old.status in ('in_review', 'changes_requested', 'approved', 'rejected') then
      null;
    else
      raise exception 'invalid status change % -> % (decisions are recorded in review_decisions)',
        old.status, new.status using errcode = '23514';
    end if;
  elsif new.current_version_id is distinct from old.current_version_id then
    raise exception 'current_version_id changes only when a new version is submitted' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger submissions_guard before update on public.submissions
  for each row execute function private.submissions_guard();

-- Nothing is hard-deleted after submission (applies to every role).
create function private.submissions_prevent_delete()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.status <> 'draft' then
    raise exception 'submitted work cannot be deleted; withdraw it instead' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger submissions_prevent_delete before delete on public.submissions
  for each row execute function private.submissions_prevent_delete();

-- ---------------------------------------------------------------------------
-- submission_versions: immutable; extracted_text / position_map may be set once (every role).
-- ---------------------------------------------------------------------------
create function private.submission_versions_immutable()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'extracted_text' - 'position_map')
     is distinct from (to_jsonb(old) - 'extracted_text' - 'position_map') then
    raise exception 'submission versions are immutable' using errcode = '42501';
  end if;
  if old.extracted_text is not null and new.extracted_text is distinct from old.extracted_text then
    raise exception 'extracted_text can only be set once' using errcode = '42501';
  end if;
  if old.position_map is not null and new.position_map is distinct from old.position_map then
    raise exception 'position_map can only be set once' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger submission_versions_immutable before update on public.submission_versions
  for each row execute function private.submission_versions_immutable();

-- ---------------------------------------------------------------------------
-- flags: reviewers confirm / dismiss / resolve, or reopen (back to open), and are recorded as
-- reviewer. `outdated` is set by the system (service role) only, and an outdated flag stays outdated.
-- RLS already limits updates to compliance staff.
-- ---------------------------------------------------------------------------
create function private.flags_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'outdated' or old.status = 'outdated' then
      raise exception 'outdated is set by the system' using errcode = '42501';
    end if;
    if new.status <> 'dismissed' then
      new.dismiss_reason := null;
    end if;
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create trigger flags_guard before update on public.flags
  for each row execute function private.flags_guard();

-- ---------------------------------------------------------------------------
-- flag_comments: stamp edits.
-- ---------------------------------------------------------------------------
create function private.flag_comments_stamp_edit()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger flag_comments_stamp_edit before update on public.flag_comments
  for each row execute function private.flag_comments_stamp_edit();

-- ---------------------------------------------------------------------------
-- audit_events: append-only for every role.
-- ---------------------------------------------------------------------------
create function private.audit_events_append_only()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'audit_events is append-only (% rejected)', tg_op using errcode = '42501';
end;
$$;

create trigger audit_events_no_update_delete before update or delete on public.audit_events
  for each row execute function private.audit_events_append_only();
create trigger audit_events_no_truncate before truncate on public.audit_events
  for each statement execute function private.audit_events_append_only();

-- ---------------------------------------------------------------------------
-- Caller check for SECURITY DEFINER workflow functions: the server (service role), a direct
-- database session (no JWT), or a signed-in compliance reviewer/manager.
-- ---------------------------------------------------------------------------
create function private.is_server_or_compliance()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select auth.role()), '') in ('service_role', '') or private.is_compliance();
$$;

-- ---------------------------------------------------------------------------
-- review_decisions: validate and apply the decision to the submission (DATA_MODEL.md §6).
--   approved          -> no open/confirmed flags; sets status + approved_version_id
--   changes_requested -> at least one confirmed flag; refills the draft from the version
--   rejected          -> sets status
-- Decisions apply to the current version of a submission that is in review.
-- ---------------------------------------------------------------------------
create function private.review_decisions_apply()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.submission_status;
  v_current uuid;
begin
  -- Runs before the RLS check, so authorize explicitly before touching the submission.
  if not private.is_server_or_compliance() then
    raise exception 'only compliance staff record review decisions' using errcode = '42501';
  end if;

  select s.status, s.current_version_id into v_status, v_current
  from public.submissions s where s.id = new.submission_id
  for update;

  if v_status is distinct from 'in_review' then
    raise exception 'only submissions in review can be decided (status is %)', v_status using errcode = '23514';
  end if;
  if new.version_id is distinct from v_current then
    raise exception 'decisions apply to the current version' using errcode = '23514';
  end if;

  new.decided_at := now();

  if new.decision = 'approved' then
    -- Flags may still arrive from a check that hasn't finished. A failed check doesn't block:
    -- reviewers can decide on the rule flags alone (WORKFLOWS.md W4).
    if exists (
      select 1 from public.check_runs c
      where c.version_id = new.version_id and c.status in ('pending', 'running')
    ) then
      raise exception 'cannot approve while a check is still running' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.flags f
      where f.submission_id = new.submission_id and f.status in ('open', 'confirmed')
    ) then
      raise exception 'cannot approve while flags are open or confirmed' using errcode = '23514';
    end if;
    update public.submissions
      set status = 'approved', approved_version_id = new.version_id
      where id = new.submission_id;

  elsif new.decision = 'changes_requested' then
    if not exists (
      select 1 from public.flags f
      where f.submission_id = new.submission_id and f.status = 'confirmed'
    ) then
      raise exception 'requesting changes requires at least one confirmed flag' using errcode = '23514';
    end if;
    update public.submissions set status = 'changes_requested' where id = new.submission_id;
    update public.submission_drafts d
      set rich_text = v.rich_text, email_subject = v.email_subject, email_html = v.email_html,
          source_url = v.source_url, file_path = v.file_path, file_name = v.file_name,
          file_mime = v.file_mime, file_size = v.file_size
      from public.submission_versions v
      where v.id = new.version_id and d.submission_id = new.submission_id;

  else -- rejected
    update public.submissions set status = 'rejected' where id = new.submission_id;
  end if;

  return new;
end;
$$;

create trigger review_decisions_apply before insert on public.review_decisions
  for each row execute function private.review_decisions_apply();

-- ---------------------------------------------------------------------------
-- Invitation acceptance (DATA_MODEL.md §2): when an invited auth user confirms their email
-- (accepts the invite), create the profile with the invited role, join the invited workspace,
-- mark the invitation accepted and record `user.joined`. Users without a pending invitation
-- get no profile and therefore see nothing.
-- ---------------------------------------------------------------------------
create function private.handle_auth_user_confirmed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_invitation public.invitations;
begin
  if new.email_confirmed_at is null or new.email is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null then
    return new;
  end if;

  select i.* into v_invitation
  from public.invitations i
  where lower(i.email) = lower(new.email) and i.status = 'pending'
  order by i.created_at desc
  limit 1
  for update;

  if not found then
    return new;
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    v_invitation.role
  )
  on conflict do nothing;

  if not exists (select 1 from public.profiles p where p.id = new.id) then
    return new; -- email already belongs to another profile; leave the invitation pending
  end if;

  if v_invitation.workspace_id is not null then
    insert into public.workspace_members (workspace_id, user_id, added_by)
    values (v_invitation.workspace_id, new.id, v_invitation.invited_by)
    on conflict do nothing;
  end if;

  update public.invitations
    set status = 'accepted', accepted_at = now()
    where id = v_invitation.id;

  insert into public.audit_events (actor_id, actor_kind, action, workspace_id, metadata)
  values (
    new.id, 'user', 'user.joined', v_invitation.workspace_id,
    jsonb_build_object('invitation_id', v_invitation.id, 'role', v_invitation.role)
  );

  return new;
end;
$$;

create trigger on_auth_user_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function private.handle_auth_user_confirmed();

-- ---------------------------------------------------------------------------
-- Risk score (DATA_MODEL.md §7)
--   score = 4 * high + 2 * medium + 1 * low   (over open + confirmed flags)
--         + 1 if the submission is in an affiliate workspace
--   risk_score = clamp(score, 1, 10)
--
-- Severity lives in the rule catalog (TypeScript code), so the server passes the catalog's
-- rule_id -> severity map to refresh_risk_score(), which it calls whenever a submission's
-- flags change (after a version check writes flags, and after a flag status change).
-- ---------------------------------------------------------------------------
create function public.compute_risk_score(
  p_high integer, p_medium integer, p_low integer, p_is_affiliate boolean
)
returns smallint
language sql immutable set search_path = ''
as $$
  select least(10, greatest(1,
    4 * coalesce(p_high, 0)
    + 2 * coalesce(p_medium, 0)
    + coalesce(p_low, 0)
    + case when p_is_affiliate then 1 else 0 end
  ))::smallint;
$$;

-- p_rule_severities: {"RULE_ID": "high" | "medium" | "low", ...} from the rule catalog.
-- Callable by compliance staff and the server (service role). Drafts keep a null score.
create function public.refresh_risk_score(p_submission_id uuid, p_rule_severities jsonb)
returns smallint
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.submission_status;
  v_kind public.workspace_kind;
  v_high integer;
  v_medium integer;
  v_low integer;
  v_unknown text;
  v_score smallint;
begin
  if not private.is_server_or_compliance() then
    raise exception 'only compliance staff or the server can refresh risk scores' using errcode = '42501';
  end if;

  select s.status, w.kind into v_status, v_kind
  from public.submissions s join public.workspaces w on w.id = s.workspace_id
  where s.id = p_submission_id;
  if not found then
    raise exception 'submission % not found', p_submission_id using errcode = 'P0002';
  end if;

  if v_status = 'draft' then
    v_score := null;
  else
    select
      count(*) filter (where p_rule_severities ->> f.rule_id = 'high'),
      count(*) filter (where p_rule_severities ->> f.rule_id = 'medium'),
      count(*) filter (where p_rule_severities ->> f.rule_id = 'low'),
      min(f.rule_id) filter (
        where coalesce(p_rule_severities ->> f.rule_id, '') not in ('high', 'medium', 'low')
      )
    into v_high, v_medium, v_low, v_unknown
    from public.flags f
    where f.submission_id = p_submission_id and f.status in ('open', 'confirmed');

    if v_unknown is not null then
      raise exception 'no severity given for rule %', v_unknown using errcode = '22023';
    end if;

    v_score := public.compute_risk_score(v_high, v_medium, v_low, v_kind = 'affiliate');
  end if;

  update public.submissions
    set risk_score = v_score
    where id = p_submission_id and risk_score is distinct from v_score;

  return v_score;
end;
$$;

revoke all on function public.refresh_risk_score(uuid, jsonb) from public, anon;
grant execute on function public.refresh_risk_score(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Start next review (the queue's "Start next review" button).
-- Returns the reviewer's next submission: their own assigned in-review work first; if they
-- have none, it takes the next unassigned one and assigns it to them in the same step, so two
-- reviewers pressing the button at once never get the same submission (FOR UPDATE SKIP LOCKED).
-- Order: overdue first (current version waiting over 2 days, same goal as the app), then
-- highest risk, then oldest. Returns null when there's nothing to review.
-- ---------------------------------------------------------------------------
create function public.start_next_review()
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  uuid;
begin
  if not private.is_compliance() then
    raise exception 'only compliance staff review submissions' using errcode = '42501';
  end if;

  select s.id into v_id
  from public.submissions s
  join public.submission_versions v on v.id = s.current_version_id
  where s.status = 'in_review' and s.assignee_id = v_uid
  order by (v.created_at < now() - interval '2 days') desc, s.risk_score desc nulls last, v.created_at
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  select s.id into v_id
  from public.submissions s
  join public.submission_versions v on v.id = s.current_version_id
  where s.status = 'in_review' and s.assignee_id is null
  order by (v.created_at < now() - interval '2 days') desc, s.risk_score desc nulls last, v.created_at
  limit 1
  for update of s skip locked;
  if v_id is null then
    return null;
  end if;

  update public.submissions set assignee_id = v_uid where id = v_id;
  return v_id;
end;
$$;

revoke all on function public.start_next_review() from public, anon;
grant execute on function public.start_next_review() to authenticated;
