-- ClearPath Adboard: private file storage (DATA_MODEL.md §9, ARCHITECTURE.md §9).
-- Bucket `submission-files`, object paths: {workspace_id}/{submission_id}/{draft | version_id}/{file_name}
-- Access mirrors workspace visibility. Files under a version folder are immutable
-- (no overwrite/delete); files under `draft/` can be replaced or removed while editing.

-- 25 MB per file, enforced by Storage itself. Tighter per-type limits (e.g. images) live in the app.
insert into storage.buckets (id, name, public, file_size_limit)
values ('submission-files', 'submission-files', false, 26214400)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

-- True when `p_name` follows the path scheme and points at a submission (and, for version
-- folders, a version of that submission) in a workspace the caller can see.
create function private.can_access_submission_object(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
  v_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if coalesce(array_length(v_parts, 1), 0) <> 3
     or v_parts[1] !~ v_uuid
     or v_parts[2] !~ v_uuid
     or (v_parts[3] <> 'draft' and v_parts[3] !~ v_uuid) then
    return false;
  end if;

  if not exists (
    select 1 from public.submissions s
    where s.id = v_parts[2]::uuid and s.workspace_id = v_parts[1]::uuid
  ) then
    return false;
  end if;

  if v_parts[3] <> 'draft' and not exists (
    select 1 from public.submission_versions v
    where v.id = v_parts[3]::uuid and v.submission_id = v_parts[2]::uuid
  ) then
    return false;
  end if;

  return private.can_see_workspace(v_parts[1]::uuid);
end;
$$;

revoke all on function private.can_access_submission_object(text) from public;
grant execute on function private.can_access_submission_object(text) to authenticated, service_role;

create policy submission_files_select on storage.objects for select to authenticated
  using (bucket_id = 'submission-files' and private.can_access_submission_object(name));

create policy submission_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'submission-files' and private.can_access_submission_object(name));

create policy submission_files_update on storage.objects for update to authenticated
  using (
    bucket_id = 'submission-files'
    and (storage.foldername(name))[3] = 'draft'
    and private.can_access_submission_object(name)
  )
  with check (
    bucket_id = 'submission-files'
    and (storage.foldername(name))[3] = 'draft'
    and private.can_access_submission_object(name)
  );

create policy submission_files_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'submission-files'
    and (storage.foldername(name))[3] = 'draft'
    and private.can_access_submission_object(name)
  );
