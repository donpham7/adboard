-- Step 7: Claude joins the check pipeline (ARCHITECTURE.md §4).
--
-- One check run now covers the rules and Claude together, so `stage` goes away and the run
-- records how the Claude step went in `ai_status`. `attempt`, `model` and `prompt_version`
-- (already on the table) describe the Claude step.

alter table public.check_runs drop column stage;
drop type public.check_stage;

-- null: the Claude step hasn't started (or the run predates it).
-- failed: it didn't finish after its attempts; the rule flags were still saved.
alter table public.check_runs add column ai_status public.check_status;

-- A draft keeps one check run, overwritten on each "Check for issues".
create unique index check_runs_one_draft_run on public.check_runs (submission_id) where scope = 'draft';

-- ---------------------------------------------------------------------------
-- "Needs wording nearby" rules become AI rules.
--
-- Reg Z asks for disclosures that are clear and conspicuous, not within N words, so Claude
-- judges these. Their ids stay, so existing flags keep pointing at the same rule. The app
-- can't change a rule's kind (rules_keep_identity); this one-off move does it here.
-- ---------------------------------------------------------------------------

alter table public.rules disable trigger rules_keep_identity;

update public.rules set kind = 'ai', params = '{}'::jsonb
where kind = 'trigger_companion';

update public.rules set description =
  'A payment amount, repayment period, down payment or rate is stated without the annual percentage rate shown clearly alongside it. An APR only in fine print, a footnote or another page doesn''t count.'
where id = 'REGZ_TRIGGER_TERM_NO_APR';

update public.rules set description =
  'A card rate or fee (including "no annual fee") is mentioned without the ongoing APR shown clearly alongside it.'
where id = 'REGZ_CARD_TERM_NO_APR';

update public.rules set description =
  'A 0% or promotional rate isn''t labeled "introductory" or "intro" right next to the rate, or doesn''t say how long it lasts and what APR applies after.'
where id = 'REGZ_INTRO_RATE_NOT_LABELED';

alter table public.rules enable trigger rules_keep_identity;
