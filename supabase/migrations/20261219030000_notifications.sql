-- Step 11: toast notifications and the manager's throughput numbers.
--
-- 1. notifications becomes a plain message: a title, a line of text and an in-app link.
--    The server writes one row per person to tell; the app shows each row once as a toast.
-- 2. public.throughput(p_days) computes the /dashboard numbers in one call.

-- ---------------------------------------------------------------------------
-- 1. notifications: title, body, url
-- ---------------------------------------------------------------------------

-- The table was never written to; any row would lack the new required text, so clear it.
delete from public.notifications;

alter table public.notifications
  drop column type,
  drop column submission_id,
  drop column flag_id,
  drop column actor_id,
  drop column payload,
  add column title text not null
    constraint notifications_title_length check (char_length(btrim(title)) between 1 and 120),
  add column body text not null
    constraint notifications_body_length check (char_length(btrim(body)) between 1 and 500),
  -- In-app links only: a path on this site. "//host" and "/\host" are treated as other
  -- sites by browsers, so the character after the first slash can't be either.
  add column url text not null
    constraint notifications_url_in_app check (char_length(url) <= 500 and url ~ '^/([^/\\]|$)');

drop type public.notification_type;

-- Access is unchanged from 20261218190100_access_control.sql and restated here so it is easy
-- to check: recipients select their own rows and may update only read_at on their own rows;
-- only the service role inserts or deletes.
revoke insert, update, delete on public.notifications from authenticated, anon;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Throughput (WORKFLOWS.md W11, ARCHITECTURE.md §13)
-- ---------------------------------------------------------------------------
-- One JSON object for the manager's page. Windows are measured back from now():
--   current  = decided in (now - p_days, now]
--   previous = decided in (now - 2*p_days, now - p_days]
-- Per window:
--   reviewed             decisions made (review_decisions rows)
--   median_seconds       median of decided_at - created_at of the version decided on
--   first_total          submissions whose first-ever decision falls in the window
--   first_approved       ... of those, how many were approved on that first decision
-- Not windowed:
--   waiting.count        submissions in review now
--   waiting.oldest_seconds  now - created_at of the oldest waiting current version
-- Per reviewer (current window): id, name, decisions, median_seconds.
--
-- security invoker: compliance staff already read every submission, version, decision and
-- profile through RLS. The page is the compliance manager's alone, so the role is checked here.
create function public.throughput(p_days integer default 30)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_now     timestamptz := now();
  v_start   timestamptz;
  v_prev    timestamptz;
  v_result  jsonb;
begin
  if private.current_user_role() is distinct from 'compliance_manager' then
    raise exception 'only compliance managers can see throughput' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'p_days must be between 1 and 365' using errcode = '22023';
  end if;

  v_start := v_now - make_interval(days => p_days);
  v_prev  := v_now - make_interval(days => 2 * p_days);

  with decisions as (
    select d.id, d.submission_id, d.decision, d.decided_by, d.decided_at,
           extract(epoch from d.decided_at - v.created_at)::double precision as seconds,
           case
             when d.decided_at > v_start and d.decided_at <= v_now then 'current'
             when d.decided_at > v_prev and d.decided_at <= v_start then 'previous'
           end as bucket
    from public.review_decisions d
    join public.submission_versions v on v.id = d.version_id
    where d.decided_at > v_prev and d.decided_at <= v_now
  ),
  firsts as (
    select distinct on (d.submission_id) d.submission_id, d.decision, d.decided_at
    from public.review_decisions d
    order by d.submission_id, d.decided_at, d.id
  ),
  first_buckets as (
    select f.decision,
           case
             when f.decided_at > v_start and f.decided_at <= v_now then 'current'
             when f.decided_at > v_prev and f.decided_at <= v_start then 'previous'
           end as bucket
    from firsts f
    where f.decided_at > v_prev and f.decided_at <= v_now
  ),
  windows as (
    select b.bucket,
           (select count(*) from decisions d where d.bucket = b.bucket) as reviewed,
           (select percentile_cont(0.5) within group (order by d.seconds)
              from decisions d where d.bucket = b.bucket) as median_seconds,
           (select count(*) from first_buckets f where f.bucket = b.bucket) as first_total,
           (select count(*) from first_buckets f
              where f.bucket = b.bucket and f.decision = 'approved') as first_approved
    from (values ('current'), ('previous')) as b (bucket)
  ),
  reviewers as (
    select d.decided_by as id,
           coalesce(nullif(btrim(p.full_name), ''), p.email, 'Former reviewer') as name,
           count(*) as decisions,
           percentile_cont(0.5) within group (order by d.seconds) as median_seconds
    from decisions d
    left join public.profiles p on p.id = d.decided_by
    where d.bucket = 'current'
    group by d.decided_by, p.full_name, p.email
  ),
  waiting as (
    select count(*) as count,
           extract(epoch from v_now - min(v.created_at))::double precision as oldest_seconds
    from public.submissions s
    left join public.submission_versions v on v.id = s.current_version_id
    where s.status = 'in_review'
  )
  select jsonb_build_object(
    'days', p_days,
    'current', (select jsonb_build_object(
        'reviewed', w.reviewed, 'median_seconds', w.median_seconds,
        'first_total', w.first_total, 'first_approved', w.first_approved)
      from windows w where w.bucket = 'current'),
    'previous', (select jsonb_build_object(
        'reviewed', w.reviewed, 'median_seconds', w.median_seconds,
        'first_total', w.first_total, 'first_approved', w.first_approved)
      from windows w where w.bucket = 'previous'),
    'waiting', (select jsonb_build_object('count', w.count, 'oldest_seconds', w.oldest_seconds)
      from waiting w),
    'reviewers', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', r.id, 'name', r.name, 'decisions', r.decisions, 'median_seconds', r.median_seconds)
        order by r.decisions desc, r.name)
      from reviewers r), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.throughput(integer) from public, anon;
grant execute on function public.throughput(integer) to authenticated;
