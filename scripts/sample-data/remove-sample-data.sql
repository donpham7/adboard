-- ClearPath Adboard: take out the sample ads that add-sample-data.sql put in.
--
-- Removes only ads whose id starts with 5a3e0000-0000-4000-8000-, together with their
-- versions, check results, flags, comments and decisions. Anything people made themselves
-- is left alone, including any notifications that point at a sample ad.
--
-- Sent ads normally can't be deleted (they are withdrawn instead), so this switches that
-- one guard off for the length of the delete and back on before it finishes.

begin;

alter table public.submissions disable trigger submissions_prevent_delete;

delete from public.submissions where id::text like '5a3e0000-0000-4000-8000-%';

alter table public.submissions enable trigger submissions_prevent_delete;

commit;
