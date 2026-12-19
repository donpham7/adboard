-- ClearPath Adboard step 9: web page, email, PDF and image submissions.
--
-- submit_draft now:
--   * checks the draft has what its type needs (copy, a web address, the email, or a file);
--   * takes the new version's id from the server (p_version_id), so the server can copy the
--     draft's file into the version's own folder, {workspace}/{submission}/{version}/{file},
--     and confirm it's there before the version exists. Versions are immutable, so the
--     version's file_path has to be right when it's created.

drop function public.submit_draft(uuid, text);

create function public.submit_draft(
  p_submission_id uuid,
  p_note text default null,
  p_version_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_submission public.submissions%rowtype;
  v_draft      public.submission_drafts%rowtype;
  v_number     integer;
  v_version_id uuid := coalesce(p_version_id, gen_random_uuid());
  v_file_path  text;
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
     or (v_submission.content_type = 'rich_text' and v_draft.rich_text is null)
     or (v_submission.content_type = 'url' and nullif(btrim(v_draft.source_url), '') is null)
     or (v_submission.content_type = 'email' and nullif(btrim(v_draft.email_html), '') is null)
     or (v_submission.content_type in ('pdf', 'image') and (v_draft.file_path is null or v_draft.file_name is null)) then
    raise exception 'the draft has no content yet' using errcode = '23514';
  end if;

  if v_draft.file_path is not null and v_draft.file_name is not null then
    v_file_path := v_submission.workspace_id || '/' || p_submission_id || '/' || v_version_id || '/' || v_draft.file_name;
  end if;

  select coalesce(max(version_number), 0) + 1 into v_number
  from public.submission_versions
  where submission_id = p_submission_id;

  insert into public.submission_versions (
    id, submission_id, version_number, rich_text, email_subject, email_html, source_url,
    file_path, file_name, file_mime, file_size, submit_note, created_by
  ) values (
    v_version_id, p_submission_id, v_number, v_draft.rich_text, v_draft.email_subject, v_draft.email_html,
    v_draft.source_url, v_file_path, v_draft.file_name, v_draft.file_mime, v_draft.file_size,
    nullif(btrim(p_note), ''), (select auth.uid())
  );

  update public.submissions
  set status = 'in_review', current_version_id = v_version_id
  where id = p_submission_id;

  return v_version_id;
end;
$$;

revoke execute on function public.submit_draft(uuid, text, uuid) from public, anon;
grant execute on function public.submit_draft(uuid, text, uuid) to authenticated;
