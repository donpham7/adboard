-- Suggested wording a reviewer writes or edits (send-back improvements).
--   flags.suggested_fix_by: who last wrote the suggested wording; null when it came from the
--   rule or the automatic check. Set by the database, never by the client.
--   A reviewer can change the wording only while the submission is in review, and never on a
--   flag that no longer applies. Blank wording is stored as null.

alter table public.flags
  add column suggested_fix_by uuid references public.profiles (id);

alter table public.flags
  add constraint flags_suggested_fix_length
  check (suggested_fix is null or char_length(suggested_fix) <= 1000);

-- Runs as the person making the change (like the original), so its checks apply to them.
create or replace function private.flags_guard()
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
  if new.suggested_fix is distinct from old.suggested_fix then
    if old.status = 'outdated' then
      raise exception 'this flag no longer applies' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.submissions s
      where s.id = new.submission_id and s.status = 'in_review'
    ) then
      raise exception 'suggested wording can only change while the submission is in review' using errcode = '42501';
    end if;
    new.suggested_fix := nullif(btrim(new.suggested_fix), '');
    new.suggested_fix_by := (select auth.uid());
  end if;
  return new;
end;
$$;
