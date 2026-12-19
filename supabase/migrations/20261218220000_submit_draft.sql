-- Sending a draft for review: the working copy becomes the next version and the submission
-- moves to In review, in one transaction (W3 step 6 in WORKFLOWS.md).
--
-- Runs as the caller (security invoker), so the usual row-level security applies: only people
-- who can edit the draft can send it, and the submissions guard checks the status change.

create function public.submit_draft(p_submission_id uuid, p_note text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_submission public.submissions%rowtype;
  v_draft      public.submission_drafts%rowtype;
  v_number     integer;
  v_version_id uuid;
begin
  select * into v_submission
  from public.submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'submission not found' using errcode = 'P0002';
  end if;

  if v_submission.status not in ('draft', 'changes_requested') then
    raise exception 'only a draft can be sent for review' using errcode = '23514';
  end if;

  select * into v_draft
  from public.submission_drafts
  where submission_id = p_submission_id;

  if not found
     or (v_submission.content_type = 'rich_text' and v_draft.rich_text is null) then
    raise exception 'the draft has no content yet' using errcode = '23514';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_number
  from public.submission_versions
  where submission_id = p_submission_id;

  insert into public.submission_versions (
    submission_id, version_number, rich_text, email_subject, email_html, source_url,
    file_path, file_name, file_mime, file_size, submit_note, created_by
  ) values (
    p_submission_id, v_number, v_draft.rich_text, v_draft.email_subject, v_draft.email_html,
    v_draft.source_url, v_draft.file_path, v_draft.file_name, v_draft.file_mime, v_draft.file_size,
    nullif(btrim(p_note), ''), (select auth.uid())
  )
  returning id into v_version_id;

  update public.submissions
  set status = 'in_review', current_version_id = v_version_id
  where id = p_submission_id;

  return v_version_id;
end;
$$;

revoke execute on function public.submit_draft(uuid, text) from public, anon;
grant execute on function public.submit_draft(uuid, text) to authenticated;
