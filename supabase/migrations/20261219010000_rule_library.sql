-- Step 6: rule library.
-- A rule made from reviewers' "Something else" flags records which flags it came from,
-- so those flags stop showing as suggested rules.
alter table public.rules
  add column source_flag_ids uuid[] not null default '{}';

-- A rule's id and kind never change (old flags and check snapshots depend on them).
create function private.rules_keep_identity()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.kind is distinct from old.kind then
    raise exception 'a rule''s id and kind can''t change; add a new rule instead' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger rules_keep_identity before update on public.rules
  for each row execute function private.rules_keep_identity();

revoke all on function private.rules_keep_identity() from public;
