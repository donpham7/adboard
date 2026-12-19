-- ClearPath Adboard: read a draft's words when its content is added, and check after sending.
--
-- * submission_drafts.extracted_text: the words read from a draft's web page, email, PDF or
--   image, so "Check for issues" and "Send for review" don't read them again. Only the server
--   sets them. When the writer changes the content, the database clears them, so the words
--   always belong to the content that's there now. The writer may clear them (a file replaced
--   by one with the same name).
-- * The check on a sent version runs after Send returns. A check still "running" after 10
--   minutes has stopped, and no longer blocks approval.
-- * Refilling a sent-back draft also refills its words.

alter table public.submission_drafts add column extracted_text text;

-- Runs as the person making the change: the server (service role) sets the words.
create function private.submission_drafts_words()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.extracted_text := null;
  elsif new.rich_text is distinct from old.rich_text
     or new.source_url is distinct from old.source_url
     or new.email_subject is distinct from old.email_subject
     or new.email_html is distinct from old.email_html
     or new.file_path is distinct from old.file_path
     or new.file_name is distinct from old.file_name
     or new.file_mime is distinct from old.file_mime
     or new.file_size is distinct from old.file_size then
    new.extracted_text := null;
  elsif new.extracted_text is not null and new.extracted_text is distinct from old.extracted_text then
    raise exception 'only the server reads a draft''s words' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger submission_drafts_words before insert or update on public.submission_drafts
  for each row execute function private.submission_drafts_words();

-- Same as before, plus: a stopped check doesn't block approval, and a sent-back draft gets
-- its words back.
create or replace function private.review_decisions_apply()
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
        -- A check still "running" after 10 minutes has stopped (the server ended mid-check).
        and coalesce(c.started_at, c.created_at) > now() - interval '10 minutes'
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
          file_mime = v.file_mime, file_size = v.file_size, extracted_text = v.extracted_text
      from public.submission_versions v
      where v.id = new.version_id and d.submission_id = new.submission_id;

  else -- rejected
    update public.submissions set status = 'rejected' where id = new.submission_id;
  end if;

  return new;
end;
$$;

