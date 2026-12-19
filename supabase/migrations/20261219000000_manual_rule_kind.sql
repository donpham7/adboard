-- Step 5 (Review): a rule kind only reviewers use. Its own migration because a new enum value
-- can't be used in the transaction that adds it.
alter type public.rule_kind add value 'manual';
