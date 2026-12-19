-- ClearPath Adboard: sample ads so a fresh install looks lived-in.
--
-- What it adds: 24 ads sent over the last 60 days in the ClearPath Financial workspace and
-- the LoanCompareSite partner workspace, with their versions, automatic-check results,
-- flags, reviewer comments and decisions. Some were approved the first time, some were sent
-- back and fixed, two were rejected, and six are waiting in the review queue now.
--
-- It uses the people who already exist (looked up by the evaluator emails, else by role) and
-- creates no sign-ins. It writes nothing to the audit log, which is append-only by design, so
-- sample ads show an empty Activity tab.
--
-- How to run: paste the whole file into the Supabase SQL editor (or psql) and run it once.
-- To take it all out again, run remove-sample-data.sql. Every sample ad's id starts with
-- 5a3e0000-0000-4000-8000-, which is how the remove script finds them.

begin;

-- Helpers live in pg_temp and disappear when the session ends.

-- An ad's lines as a rich-text document, plus where each line sits in the editor
-- (the same shape the app stores, so highlights land on the right words).
create function pg_temp.doc_and_segments(p_text text, out doc jsonb, out segments jsonb)
language plpgsql as $$
declare
  v_line text;
  v_pos int := 0;
  v_t int := 0;
  v_first boolean := true;
begin
  doc := jsonb_build_object('type', 'doc', 'content', '[]'::jsonb);
  segments := '[]'::jsonb;
  foreach v_line in array string_to_array(p_text, E'\n') loop
    if v_line = '' then continue; end if;
    if not v_first then v_t := v_t + 1; end if;
    v_first := false;
    doc := jsonb_set(doc, '{content}', (doc -> 'content') || jsonb_build_array(
      jsonb_build_object('type', 'paragraph', 'content',
        jsonb_build_array(jsonb_build_object('type', 'text', 'text', v_line)))));
    segments := segments || jsonb_build_array(jsonb_build_object('t', v_t, 'p', v_pos + 1, 'n', char_length(v_line)));
    v_t := v_t + char_length(v_line);
    v_pos := v_pos + char_length(v_line) + 2;
  end loop;
end $$;

create function pg_temp.sample_id(p_kind int, p_n int) returns uuid
language sql immutable as $$
  select format('5a3e%s-0000-4000-8000-%s', lpad(p_kind::text, 4, '0'), lpad(p_n::text, 12, '0'))::uuid
$$;

create function pg_temp.html_escape(p text) returns text
language sql immutable as $$
  select replace(replace(replace(p, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
$$;

do $$
declare
  -- What each rule's flag says, and the wording it suggests.
  c_words constant jsonb := $words${
    "UDAAP_GUARANTEED_APPROVAL": ["Promising approval is misleading: every application is reviewed, and some are declined.", "Check your rate in minutes"],
    "UDAAP_NO_CREDIT_CHECK": ["ClearPath checks credit on every application, so this claim is false.", "Checking your rate won't affect your credit score"],
    "REGZ_TRIGGER_TERM_NO_APR": ["A payment amount is a trigger term under Reg Z, so the APR and the loan terms must appear with it.", "Payments as low as $189/mo for 60 months at 12.99% APR"],
    "REGZ_CARD_TERM_NO_APR": ["Mentioning a card fee or rate means the ongoing APR must be shown clearly alongside it.", "No annual fee. 19.99%-29.99% variable APR after the intro period"],
    "REGZ_INTRO_RATE_NOT_LABELED": ["A promotional rate has to be labeled intro and show the rate that applies afterwards.", "0% intro APR for 15 months, then 19.99%-29.99% variable APR"],
    "CANSPAM_UNSUBSCRIBE_MISSING": ["Marketing email needs a working unsubscribe link and a postal address.", "Unsubscribe anytime. ClearPath Financial, 100 Main St, Springfield"],
    "UDAAP_MISLEADING_CLAIM": ["Not everyone qualifies; approval and rate depend on credit, so this misleads applicants.", "See if you qualify"],
    "FTC_PAID_RELATIONSHIP_UNDISCLOSED": ["The partner is paid for referrals, so the page has to say so before the recommendation.", "We may earn a commission when you apply through our links."],
    "FTC_UNSUPPORTED_TESTIMONIAL": ["A testimonial needs to be from a real customer whose experience is typical, or say it isn't.", "Results vary. Rates depend on your credit."],
    "REGZ_RATE_NOT_OFFERED": ["ClearPath's lowest personal loan APR is 8.99%, so this rate isn't one we offer.", "Rates from 8.99% APR"],
    "FCRA_PREAPPROVED_ON_PREQUAL": ["This is a prequalification, not a firm offer of credit, so it can't be called pre-approved.", "You may prequalify"],
    "SAFE_NMLS_ID_MISSING": ["Mortgage ads need the company's NMLS ID.", "ClearPath Financial, NMLS #123456"],
    "ECOA_DISCOURAGING_LANGUAGE": ["Saying who shouldn't apply can discourage protected groups from applying.", "Anyone can apply; we'll review your whole application."],
    "TCPA_OPT_OUT_MISSING": ["Marketing texts need a way to opt out.", "Reply STOP to opt out."],
    "REVIEWER_OTHER": ["Reviewer note.", null]
  }$words$::jsonb;

  -- The ads. Each version lists its flags (key, rule, quote or null, where it came from, its
  -- status when the decision was made), an optional reviewer comment and writer reply, and the
  -- decision. A flag key seen in an earlier version is carried forward; earlier flags that are
  -- open or confirmed and missing from the new version become outdated.
  c_ads constant jsonb := $ads$[
  {"n":1,"ws":"internal","title":"Spring personal loan email","type":"email","product":"personal_loan","channel":"email","assignee":"reviewer",
   "versions":[{"days":58,"text":"Spring into your next project\nBorrow $5,000 to $40,000 for the things that matter.\nRates from 8.99% to 29.99% APR. Terms from 24 to 60 months.\nUnsubscribe anytime. ClearPath Financial, 100 Main St, Springfield.","flags":[],
     "decision":{"kind":"approved","by":"reviewer","hours":5}}]},

  {"n":2,"ws":"partner","title":"Best personal loans of 2027 roundup","type":"url","url":"https://www.loancomparesite.example/best-personal-loans","product":"personal_loan","channel":"web","assignee":"reviewer",
   "versions":[
    {"days":56,"text":"The 7 best personal loans of 2027\nClearPath Financial: our top pick\nGuaranteed approval in minutes, even with bad credit.\nPayments as low as $189/mo.\nApply now on ClearPath's site.",
     "flags":[{"key":"a","rule":"UDAAP_GUARANTEED_APPROVAL","quote":"Guaranteed approval","src":"rule","status":"confirmed","comment":"Please take this out. We can't promise approval.","reply":"Removed in the next version."},
              {"key":"b","rule":"REGZ_TRIGGER_TERM_NO_APR","quote":"$189/mo","src":"ai","status":"confirmed"},
              {"key":"c","rule":"FTC_PAID_RELATIONSHIP_UNDISCLOSED","quote":null,"src":"rule","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":20,"note":"Three fixes, then it's good to go."}},
    {"days":54,"text":"The 7 best personal loans of 2027\nWe may earn a commission when you apply through our links.\nClearPath Financial: our top pick\nCheck your rate in minutes.\nPayments as low as $189/mo for 60 months at 12.99% APR.\nApply now on ClearPath's site.",
     "flags":[],"decision":{"kind":"approved","by":"reviewer","hours":3}}]},

  {"n":3,"ws":"internal","title":"ClearPath Card launch banner","type":"rich_text","product":"credit_card","channel":"display_ad","assignee":"manager",
   "versions":[
    {"days":53,"text":"Meet the ClearPath Card\n0% APR for 15 months on purchases\nNo annual fee\nApply in minutes",
     "flags":[{"key":"a","rule":"REGZ_INTRO_RATE_NOT_LABELED","quote":"0% APR for 15 months","src":"ai","status":"confirmed"},
              {"key":"b","rule":"REGZ_CARD_TERM_NO_APR","quote":"No annual fee","src":"ai","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"manager","hours":26}},
    {"days":51,"text":"Meet the ClearPath Card\n0% intro APR for 15 months on purchases, then 19.99%-29.99% variable APR\nNo annual fee\nApply in minutes",
     "flags":[{"key":"b","rule":"REGZ_CARD_TERM_NO_APR","quote":"No annual fee","src":"ai","status":"dismissed","reason":"The ongoing APR is right above it now."}],
     "decision":{"kind":"approved","by":"manager","hours":4}}]},

  {"n":4,"ws":"internal","title":"Debt consolidation landing page","type":"url","url":"https://www.clearpath.example/debt-consolidation","product":"personal_loan","channel":"web","assignee":"reviewer",
   "versions":[{"days":50,"text":"Simplify your debt with one fixed monthly payment\nCombine credit card balances into a single personal loan.\nRates from 8.99% to 29.99% APR. Loan terms from 24 to 60 months.\nChecking your rate won't affect your credit score.","flags":[],
     "decision":{"kind":"approved","by":"reviewer","hours":2}}]},

  {"n":5,"ws":"partner","title":"No credit check loans article","type":"url","url":"https://www.loancomparesite.example/no-credit-check-loans","product":"personal_loan","channel":"web","assignee":"reviewer",
   "versions":[{"days":48,"text":"Need cash fast? No credit check loans from ClearPath\nEveryone qualifies, no matter your history.\nGet up to $75,000 today.",
     "flags":[{"key":"a","rule":"UDAAP_NO_CREDIT_CHECK","quote":"No credit check","src":"rule","status":"confirmed"},
              {"key":"b","rule":"UDAAP_MISLEADING_CLAIM","quote":"Everyone qualifies","src":"ai","status":"confirmed"},
              {"key":"c","rule":"REGZ_AMOUNT_NOT_OFFERED","quote":"$75,000","src":"rule","status":"confirmed"},
              {"key":"d","rule":"FTC_PAID_RELATIONSHIP_UNDISCLOSED","quote":null,"src":"rule","status":"confirmed"}],
     "decision":{"kind":"rejected","by":"reviewer","hours":30,"note":"The whole article is built on claims we can't make. Please start from our approved partner copy."}}]},

  {"n":6,"ws":"internal","title":"Home improvement social post","type":"rich_text","product":"personal_loan","channel":"social","assignee":"reviewer",
   "versions":[{"days":46,"text":"Kitchen dreams? Make them real with a ClearPath personal loan.\nRates from 8.99% APR. Check your rate in minutes.","flags":[],
     "decision":{"kind":"approved","by":"reviewer","hours":1.5}}]},

  {"n":7,"ws":"internal","title":"Mortgage prequal mailer","type":"rich_text","product":"mortgage_prequal","channel":"print","assignee":"manager",
   "versions":[
    {"days":44,"text":"You're pre-approved for a home loan!\nSee how much house you can afford in 5 minutes.\nCall 1-800-555-0123 today.",
     "flags":[{"key":"a","rule":"FCRA_PREAPPROVED_ON_PREQUAL","quote":"pre-approved","src":"rule","status":"confirmed","comment":"This is a prequalification, not a firm offer.","reply":"Got it, changing it to prequalify."},
              {"key":"b","rule":"SAFE_NMLS_ID_MISSING","quote":null,"src":"rule","status":"confirmed"},
              {"key":"c","rule":"FHA_EQUAL_HOUSING_MISSING","quote":null,"src":"rule","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"manager","hours":22}},
    {"days":41,"text":"You may prequalify for a home loan\nSee how much house you can afford in 5 minutes.\nCall 1-800-555-0123 today.\nClearPath Financial, NMLS #123456. Equal Housing Lender.",
     "flags":[],"decision":{"kind":"approved","by":"manager","hours":6}}]},

  {"n":8,"ws":"partner","title":"Card comparison table","type":"rich_text","product":"credit_card","channel":"web","assignee":"reviewer",
   "versions":[
    {"days":40,"text":"Compare cash back cards\nClearPath Card: 0% APR for 18 months, no annual fee\nRated 4.9 stars by our readers",
     "flags":[{"key":"a","rule":"REGZ_INTRO_RATE_NOT_LABELED","quote":"0% APR for 18 months","src":"ai","status":"confirmed"},
              {"key":"b","rule":"FTC_PAID_RELATIONSHIP_UNDISCLOSED","quote":null,"src":"rule","status":"confirmed"},
              {"key":"c","rule":"REGZ_RATE_NOT_OFFERED","quote":"0% APR for 18 months","src":"rule","status":"dismissed","reason":"Same issue as flag 1."}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":28}},
    {"days":37,"text":"Compare cash back cards\nWe may earn a commission when you apply through our links.\nClearPath Card: 0% intro APR for 15 months, then 19.99%-29.99% variable APR. No annual fee.\nRated 4.9 stars by our readers",
     "flags":[{"key":"d","rule":"FTC_UNSUPPORTED_TESTIMONIAL","quote":"Rated 4.9 stars by our readers","src":"ai","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":8,"note":"Nearly there. Where does the 4.9 rating come from?"}},
    {"days":35,"text":"Compare cash back cards\nWe may earn a commission when you apply through our links.\nClearPath Card: 0% intro APR for 15 months, then 19.99%-29.99% variable APR. No annual fee.",
     "flags":[],"decision":{"kind":"approved","by":"reviewer","hours":2}}]},

  {"n":9,"ws":"internal","title":"Summer travel card email","type":"email","product":"credit_card","channel":"email","assignee":"reviewer",
   "versions":[{"days":33,"text":"Your summer trip, on us?\nEarn 3x points on travel with the ClearPath Card.\n19.99%-29.99% variable APR. No annual fee.\nUnsubscribe anytime. ClearPath Financial, 100 Main St, Springfield.","flags":[],
     "decision":{"kind":"approved","by":"reviewer","hours":4}}]},

  {"n":10,"ws":"internal","title":"Payday alternative search ad","type":"rich_text","product":"personal_loan","channel":"search_ad","assignee":"manager",
   "versions":[{"days":31,"text":"Skip the payday lender\nLoans for people with perfect credit only\n$250 a month. Apply today.",
     "flags":[{"key":"a","rule":"ECOA_DISCOURAGING_LANGUAGE","quote":"Loans for people with perfect credit only","src":"ai","status":"confirmed"},
              {"key":"b","rule":"REGZ_TRIGGER_TERM_NO_APR","quote":"$250 a month","src":"ai","status":"confirmed"}],
     "decision":{"kind":"rejected","by":"manager","hours":10,"note":"This targets the wrong audience and discourages applicants. Let's talk before a new draft."}}]},

  {"n":11,"ws":"partner","title":"Budgeting tips newsletter","type":"email","product":"personal_loan","channel":"email","assignee":"reviewer",
   "versions":[
    {"days":29,"text":"5 ways to budget smarter this fall\nTip 3: consolidate high-interest debt with ClearPath.\nRates from 8.99% to 29.99% APR.",
     "flags":[{"key":"a","rule":"CANSPAM_UNSUBSCRIBE_MISSING","quote":null,"src":"rule","status":"confirmed"},
              {"key":"b","rule":"FTC_PAID_RELATIONSHIP_UNDISCLOSED","quote":null,"src":"rule","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":5}},
    {"days":28,"text":"5 ways to budget smarter this fall\nTip 3: consolidate high-interest debt with ClearPath.\nRates from 8.99% to 29.99% APR.\nWe may earn a commission when you apply through our links.\nUnsubscribe anytime. LoanCompareSite, 42 Elm St, Austin.",
     "flags":[],"decision":{"kind":"approved","by":"reviewer","hours":1}}]},

  {"n":12,"ws":"internal","title":"Back to school SMS","type":"rich_text","product":"credit_card","channel":"sms","assignee":"reviewer",
   "versions":[
    {"days":26,"text":"ClearPath: Back to school? Get the ClearPath Card with no annual fee and 19.99%-29.99% variable APR. clearpath.example/card",
     "flags":[{"key":"a","rule":"TCPA_OPT_OUT_MISSING","quote":null,"src":"rule","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":3}},
    {"days":25,"text":"ClearPath: Back to school? Get the ClearPath Card with no annual fee and 19.99%-29.99% variable APR. clearpath.example/card Reply STOP to opt out.",
     "flags":[],"decision":{"kind":"approved","by":"reviewer","hours":1}}]},

  {"n":13,"ws":"internal","title":"Personal loan video script","type":"rich_text","product":"personal_loan","channel":"video","assignee":"manager",
   "versions":[{"days":23,"text":"Narrator: Life happens. ClearPath is here for it.\nOn screen: Rates from 8.99% to 29.99% APR. Terms 24-60 months. Subject to credit approval.","flags":[],
     "decision":{"kind":"approved","by":"manager","hours":7}}]},

  {"n":14,"ws":"partner","title":"Credit card review page","type":"url","url":"https://www.loancomparesite.example/clearpath-card-review","product":"credit_card","channel":"web","assignee":"reviewer",
   "versions":[
    {"days":21,"text":"ClearPath Card review\nWe may earn a commission when you apply through our links.\nBest card I ever had! - Jamie R.\nNo annual fee and great rewards.",
     "flags":[{"key":"a","rule":"FTC_UNSUPPORTED_TESTIMONIAL","quote":"Best card I ever had! - Jamie R.","src":"ai","status":"confirmed","comment":"Is Jamie a real customer? If so we need a note that results vary.","reply":"Yes, from our reader survey. Adding the note."},
              {"key":"b","rule":"REGZ_CARD_TERM_NO_APR","quote":"No annual fee","src":"ai","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":18}},
    {"days":19,"text":"ClearPath Card review\nWe may earn a commission when you apply through our links.\nBest card I ever had! - Jamie R., reader survey. Results vary.\nNo annual fee. 19.99%-29.99% variable APR. Great rewards.",
     "flags":[{"key":"a","rule":"FTC_UNSUPPORTED_TESTIMONIAL","quote":"Best card I ever had! - Jamie R., reader survey. Results vary.","src":"ai","status":"resolved"}],
     "decision":{"kind":"approved","by":"reviewer","hours":5}}]},

  {"n":15,"ws":"internal","title":"Fall rate drop announcement","type":"rich_text","product":"personal_loan","channel":"web","assignee":"reviewer",
   "versions":[
    {"days":16,"text":"Rates just dropped!\nPersonal loans now from 2.99% APR.\nCheck your rate in minutes.",
     "flags":[{"key":"a","rule":"REGZ_RATE_NOT_OFFERED","quote":"2.99% APR","src":"rule","status":"confirmed","comment":"Our floor is 8.99%. Typo?","reply":"Yes, sorry. Fixed."}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":2}},
    {"days":15,"text":"Rates just dropped!\nPersonal loans now from 8.99% APR.\nCheck your rate in minutes.",
     "flags":[],"decision":{"kind":"approved","by":"reviewer","hours":1}}]},

  {"n":16,"ws":"internal","title":"Holiday card promo email","type":"email","product":"credit_card","channel":"email","assignee":"manager",
   "versions":[{"days":12,"text":"Give more this season\nGet the ClearPath Card: 19.99%-29.99% variable APR, no annual fee.\nUnsubscribe anytime. ClearPath Financial, 100 Main St, Springfield.","flags":[],
     "decision":{"kind":"approved","by":"manager","hours":3}}]},

  {"n":17,"ws":"partner","title":"Personal loan calculator page","type":"url","url":"https://www.loancomparesite.example/loan-calculator","product":"personal_loan","channel":"web","assignee":"reviewer",
   "versions":[{"days":10,"text":"Personal loan calculator\nWe may earn a commission when you apply through our links.\nSee your estimated payment with ClearPath: rates from 8.99% to 29.99% APR, terms from 24 to 60 months.","flags":[],
     "decision":{"kind":"approved","by":"reviewer","hours":2.5}}]},

  {"n":18,"ws":"internal","title":"New Year debt reset banner","type":"rich_text","product":"personal_loan","channel":"display_ad","assignee":"reviewer",
   "versions":[
    {"days":8,"text":"New year, less debt\nOne payment of $189/mo\nCheck your rate",
     "flags":[{"key":"a","rule":"REGZ_TRIGGER_TERM_NO_APR","quote":"$189/mo","src":"ai","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":4}},
    {"days":6,"text":"New year, less debt\nOne payment of $189/mo for 60 months at 12.99% APR\nCheck your rate",
     "flags":[],"decision":{"kind":"approved","by":"reviewer","hours":2}}]},

  {"n":19,"ws":"internal","title":"Winter card offer landing page","type":"url","url":"https://www.clearpath.example/card-winter","product":"credit_card","channel":"web","assignee":"reviewer",
   "versions":[{"days":3,"text":"Warm up to 0% APR for 15 months\nNo annual fee, ever.\nApply in minutes.",
     "flags":[{"key":"a","rule":"REGZ_INTRO_RATE_NOT_LABELED","quote":"0% APR for 15 months","src":"ai","status":"open"},
              {"key":"b","rule":"REGZ_CARD_TERM_NO_APR","quote":"No annual fee, ever.","src":"ai","status":"open"}]}]},

  {"n":20,"ws":"partner","title":"Top lenders for fair credit","type":"url","url":"https://www.loancomparesite.example/fair-credit-lenders","product":"personal_loan","channel":"web","assignee":null,
   "versions":[{"days":2,"text":"Top lenders for fair credit\nClearPath: guaranteed approval for fair credit borrowers.\nRates from 8.99% APR.",
     "flags":[{"key":"a","rule":"UDAAP_GUARANTEED_APPROVAL","quote":"guaranteed approval","src":"rule","status":"open"},
              {"key":"b","rule":"FTC_PAID_RELATIONSHIP_UNDISCLOSED","quote":null,"src":"rule","status":"open"}]}]},

  {"n":21,"ws":"internal","title":"Refer a friend email","type":"email","product":"personal_loan","channel":"email","assignee":null,
   "versions":[{"days":1.5,"text":"Give $50, get $50\nRefer a friend to ClearPath personal loans.\nUnsubscribe anytime. ClearPath Financial, 100 Main St, Springfield.","flags":[]}]},

  {"n":22,"ws":"internal","title":"Mortgage prequal social post","type":"rich_text","product":"mortgage_prequal","channel":"social","assignee":"manager",
   "versions":[{"days":1,"text":"Thinking about buying? See if you prequalify in 5 minutes.\nClearPath Financial. Equal Housing Lender.",
     "flags":[{"key":"a","rule":"SAFE_NMLS_ID_MISSING","quote":null,"src":"rule","status":"open"}]}]},

  {"n":23,"ws":"partner","title":"Debt payoff guide","type":"rich_text","product":"personal_loan","channel":"web","assignee":"reviewer",
   "versions":[
    {"days":6,"text":"How to pay off $20,000 of debt\nStep 2: a consolidation loan from ClearPath.\nEveryone qualifies for our best rate.",
     "flags":[{"key":"a","rule":"UDAAP_MISLEADING_CLAIM","quote":"Everyone qualifies for our best rate","src":"ai","status":"confirmed"},
              {"key":"b","rule":"FTC_PAID_RELATIONSHIP_UNDISCLOSED","quote":null,"src":"rule","status":"confirmed"}],
     "decision":{"kind":"changes_requested","by":"reviewer","hours":6}},
    {"days":0.6,"text":"How to pay off $20,000 of debt\nWe may earn a commission when you apply through our links.\nStep 2: a consolidation loan from ClearPath.\nRates depend on your credit.",
     "flags":[]}]},

  {"n":24,"ws":"internal","title":"Spring card retargeting ad","type":"rich_text","product":"credit_card","channel":"display_ad","assignee":null,
   "versions":[{"days":0.3,"text":"Still thinking it over?\nThe ClearPath Card: no annual fee and 19.99%-29.99% variable APR.\nApply in minutes.","flags":[]}]}
  ]$ads$::jsonb;

  v_manager uuid; v_reviewer uuid; v_marketer uuid; v_partner uuid;
  v_internal uuid; v_partner_ws uuid;
  v_ad jsonb; v_version jsonb; v_flag jsonb;
  v_sub uuid; v_ver uuid; v_flag_id uuid;
  v_writer uuid; v_ws uuid; v_assignee uuid; v_decider uuid;
  v_at timestamptz; v_vnum int; v_fnum int;
  v_text text; v_doc jsonb; v_segments jsonb; v_lines text[]; v_quote text; v_start int;
  v_keys jsonb; v_seen text[]; v_status text; v_words jsonb; v_missing text;
begin
  if exists (select 1 from public.submissions where id::text like '5a3e0000-0000-4000-8000-%') then
    raise exception 'Sample data is already loaded. Run remove-sample-data.sql first if you want to load it again.';
  end if;

  -- Every flag names a rule that ships with the app (in the migrations).
  select string_agg(distinct f ->> 'rule', ', ') into v_missing
    from jsonb_array_elements(c_ads) a,
         jsonb_array_elements(a -> 'versions') v,
         jsonb_array_elements(v -> 'flags') f
    where not exists (select 1 from public.rules r where r.id = f ->> 'rule');
  if v_missing is not null then
    raise exception 'These rules aren''t in this database: %. Push the migrations first.', v_missing;
  end if;

  -- People: the evaluator sign-ins if they exist, else the first person with each role.
  select id into v_manager from public.profiles where email = 'manager@clearpath.test';
  if v_manager is null then select id into v_manager from public.profiles where role = 'compliance_manager' order by created_at limit 1; end if;
  select id into v_reviewer from public.profiles where email = 'reviewer@clearpath.test';
  if v_reviewer is null then select id into v_reviewer from public.profiles where role = 'compliance_reviewer' order by created_at limit 1; end if;
  select id into v_marketer from public.profiles where email = 'marketer@clearpath.test';
  if v_marketer is null then select id into v_marketer from public.profiles where role = 'marketer' order by created_at limit 1; end if;
  select id into v_partner from public.profiles where email = 'partner@loancomparesite.test';
  if v_partner is null then select id into v_partner from public.profiles where role = 'affiliate_user' order by created_at limit 1; end if;

  select id into v_internal from public.workspaces where kind = 'internal' limit 1;
  select w.id into v_partner_ws from public.workspaces w
    where w.kind = 'affiliate' and w.name = 'LoanCompareSite' limit 1;
  if v_partner_ws is null then
    select w.id into v_partner_ws from public.workspaces w
      join public.workspace_members m on m.workspace_id = w.id and m.user_id = v_partner
      where w.kind = 'affiliate' order by w.created_at limit 1;
  end if;

  if v_manager is null or v_reviewer is null or v_marketer is null or v_internal is null then
    raise exception 'Needs a compliance manager, a compliance reviewer, a marketer and the ClearPath workspace. Run the production setup first.';
  end if;
  if v_partner is null or v_partner_ws is null then
    raise notice 'No partner user or partner workspace found; partner ads go to the ClearPath workspace instead.';
  end if;

  v_fnum := 0;
  for v_ad in select * from jsonb_array_elements(c_ads) loop
    v_sub := pg_temp.sample_id(0, (v_ad ->> 'n')::int);
    if v_ad ->> 'ws' = 'partner' and v_partner_ws is not null then
      v_ws := v_partner_ws; v_writer := v_partner;
    else
      v_ws := v_internal; v_writer := v_marketer;
    end if;
    v_assignee := case v_ad ->> 'assignee' when 'reviewer' then v_reviewer when 'manager' then v_manager else null end;
    v_at := now() - (((v_ad -> 'versions' -> 0 ->> 'days')::numeric + 0.1) * interval '1 day');

    insert into public.submissions (id, workspace_id, title, content_type, product, channel, status, assignee_id, submitted_by, created_at, updated_at)
    values (v_sub, v_ws, v_ad ->> 'title', (v_ad ->> 'type')::public.content_type, (v_ad ->> 'product')::public.product,
            (v_ad ->> 'channel')::public.channel, 'draft', v_assignee, v_writer, v_at, v_at);
    insert into public.submission_drafts (submission_id) values (v_sub);

    v_vnum := 0;
    v_keys := '{}'::jsonb;  -- flag key -> flag id
    for v_version in select * from jsonb_array_elements(v_ad -> 'versions') loop
      v_vnum := v_vnum + 1;
      v_ver := pg_temp.sample_id(1, (v_ad ->> 'n')::int * 10 + v_vnum);
      v_at := now() - ((v_version ->> 'days')::numeric * interval '1 day');
      v_text := v_version ->> 'text';
      select doc, segments into v_doc, v_segments from pg_temp.doc_and_segments(v_text);
      v_lines := string_to_array(v_text, E'\n');

      insert into public.submission_versions (
        id, submission_id, version_number, rich_text, email_subject, email_html, source_url,
        extracted_text, position_map, created_by, created_at)
      values (
        v_ver, v_sub, v_vnum,
        case when v_ad ->> 'type' = 'rich_text' then v_doc end,
        case when v_ad ->> 'type' = 'email' then v_lines[1] end,
        case when v_ad ->> 'type' = 'email' then
          '<html><body style="font-family:Arial,sans-serif">' ||
          (select string_agg('<p>' || pg_temp.html_escape(l) || '</p>', '') from unnest(v_lines[2:]) l) ||
          '</body></html>' end,
        case when v_ad ->> 'type' = 'url' then v_ad ->> 'url' end,
        v_text,
        case when v_ad ->> 'type' = 'rich_text'
          then jsonb_build_object('kind', 'rich_text', 'segments', v_segments)
          else jsonb_build_object('kind', 'text') end,
        v_writer, v_at);

      update public.submissions set current_version_id = v_ver, status = 'in_review' where id = v_sub;

      insert into public.check_runs (submission_id, version_id, scope, status, ai_status, model, prompt_version, started_at, finished_at, created_at)
      values (v_sub, v_ver, 'version', 'done', 'done', 'claude-opus-5-5', '2026-12-19.2', v_at, v_at + interval '18 seconds', v_at);

      -- Earlier flags that are still waiting and aren't in this version: fixed.
      v_seen := array(select f ->> 'key' from jsonb_array_elements(v_version -> 'flags') f);
      update public.flags set status = 'outdated'
        where submission_id = v_sub and status in ('open', 'confirmed')
          and id in (select (value #>> '{}')::uuid from jsonb_each(v_keys) where not (key = any (v_seen)));

      for v_flag in select * from jsonb_array_elements(v_version -> 'flags') loop
        v_quote := v_flag ->> 'quote';
        v_start := case when v_quote is null then null else strpos(v_text, v_quote) - 1 end;
        if v_quote is not null and v_start < 0 then
          raise exception 'Sample ad % version %: "%" is not in the text', v_ad ->> 'n', v_vnum, v_quote;
        end if;
        v_status := v_flag ->> 'status';

        if v_keys ? (v_flag ->> 'key') then
          v_flag_id := (v_keys ->> (v_flag ->> 'key'))::uuid;
          update public.flags set status = v_status::public.flag_status, dismiss_reason = v_flag ->> 'reason'
            where id = v_flag_id;
          insert into public.flag_occurrences (flag_id, version_id, quoted_text, location, match_kind)
          values (v_flag_id, v_ver, v_quote,
                  case when v_start is null then null else jsonb_build_object('type', 'text', 'field', 'body', 'start', v_start, 'end', v_start + char_length(v_quote)) end,
                  'carried');
        else
          v_fnum := v_fnum + 1;
          v_flag_id := pg_temp.sample_id(2, v_fnum);
          v_words := c_words -> (v_flag ->> 'rule');
          insert into public.flags (id, submission_id, rule_id, explanation, suggested_fix, source, status, dismiss_reason,
                                    reviewed_by, reviewed_at, created_at)
          values (v_flag_id, v_sub, v_flag ->> 'rule',
                  coalesce(v_words ->> 0, 'This needs a closer look.'), v_words ->> 1,
                  (v_flag ->> 'src')::public.flag_source, v_status::public.flag_status, v_flag ->> 'reason',
                  case when v_status <> 'open' then coalesce(v_assignee, v_reviewer) end,
                  case when v_status <> 'open' then v_at + interval '1 hour' end,
                  v_at + interval '20 seconds');
          insert into public.flag_occurrences (flag_id, version_id, quoted_text, location, match_kind)
          values (v_flag_id, v_ver, v_quote,
                  case when v_start is null then null else jsonb_build_object('type', 'text', 'field', 'body', 'start', v_start, 'end', v_start + char_length(v_quote)) end,
                  'new');
          v_keys := v_keys || jsonb_build_object(v_flag ->> 'key', v_flag_id);
        end if;

        if v_flag ? 'comment' then
          insert into public.flag_comments (flag_id, author_id, body, created_at)
          values (v_flag_id, coalesce(v_assignee, v_reviewer), v_flag ->> 'comment', v_at + interval '50 minutes');
        end if;
        if v_flag ? 'reply' then
          insert into public.flag_comments (flag_id, author_id, body, created_at)
          values (v_flag_id, v_writer, v_flag ->> 'reply', v_at + interval '3 hours');
        end if;
      end loop;

      if v_version ? 'decision' then
        v_decider := case v_version -> 'decision' ->> 'by' when 'manager' then v_manager else v_reviewer end;
        insert into public.review_decisions (submission_id, version_id, decision, note, decided_by)
        values (v_sub, v_ver, (v_version -> 'decision' ->> 'kind')::public.review_decision,
                v_version -> 'decision' ->> 'note', v_decider);
        -- Recording a decision stamps it with the current time; put it back when it happened.
        update public.review_decisions
          set decided_at = v_at + ((v_version -> 'decision' ->> 'hours')::numeric * interval '1 hour')
          where version_id = v_ver;
      end if;
    end loop;

    perform public.refresh_risk_score(v_sub);
  end loop;

  -- Lists sort by "last updated", which the database stamps with the current time on every
  -- change. Set it to when each ad last really changed: its newest version or decision.
  alter table public.submissions disable trigger submissions_set_updated_at;
  update public.submissions s
    set updated_at = greatest(
      (select max(v.created_at) from public.submission_versions v where v.submission_id = s.id),
      (select max(d.decided_at) from public.review_decisions d where d.submission_id = s.id))
    where s.id::text like '5a3e0000-0000-4000-8000-%';
  alter table public.submissions enable trigger submissions_set_updated_at;

  raise notice 'Added % sample ads.', jsonb_array_length(c_ads);
end $$;

commit;
