-- Step 5 (Review).
--   1. "Something else": a reviewer-only rule for problems no rule covers yet, so every flag
--      still points at a rule. Repeated "Something else" flags show managers what to add.
--   2. start_next_review() can skip submissions whose decision is still waiting out its
--      6-second undo, so the next item opens straight away.

-- 1. Manual rules take no parameters; the engine and the AI never use them.
alter table public.rules drop constraint rules_params_shape;
alter table public.rules add constraint rules_params_shape check (coalesce(
  jsonb_typeof(params) = 'object' and case kind
    when 'banned_phrase' then jsonb_typeof(params -> 'phrases') = 'array'
      and jsonb_array_length(params -> 'phrases') > 0
    when 'required_phrase' then jsonb_typeof(params -> 'phrases') = 'array'
      and jsonb_array_length(params -> 'phrases') > 0
    when 'trigger_companion' then jsonb_typeof(params -> 'triggers') = 'array'
      and jsonb_array_length(params -> 'triggers') > 0
      and jsonb_typeof(params -> 'companions') = 'array'
      and jsonb_array_length(params -> 'companions') > 0
      and jsonb_typeof(params -> 'window') = 'number'
      and (params ->> 'window')::numeric between 1 and 200
    when 'product_terms' then params ->> 'measure' in ('apr', 'amount')
    else true
  end, false));

insert into public.rules (id, title, regulation, citation, description, suggested_fix, severity, kind, params)
values (
  'REVIEWER_OTHER',
  'Something else',
  'Other',
  null,
  'A reviewer found a problem that no rule covers yet.',
  null,
  'medium',
  'manual',
  '{}'
);

-- Only compliance staff add flags by hand, under an active rule.
drop policy flags_insert_manual on public.flags;
create policy flags_insert_manual on public.flags for insert to authenticated
  with check (
    private.is_compliance()
    and source = 'manual'
    and status = 'open'
    and created_by = (select auth.uid())
    and exists (select 1 from public.rules r where r.id = rule_id and r.active)
  );

-- 2. Same order and locking as before; p_skip lists submissions to pass over.
drop function public.start_next_review();

create function public.start_next_review(p_skip uuid[] default '{}')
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
  where s.status = 'in_review' and s.assignee_id = v_uid and s.id <> all (coalesce(p_skip, '{}'))
  order by (v.created_at < now() - interval '2 days') desc, s.risk_score desc nulls last, v.created_at
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  select s.id into v_id
  from public.submissions s
  join public.submission_versions v on v.id = s.current_version_id
  where s.status = 'in_review' and s.assignee_id is null and s.id <> all (coalesce(p_skip, '{}'))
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

revoke all on function public.start_next_review(uuid[]) from public, anon;
grant execute on function public.start_next_review(uuid[]) to authenticated;
