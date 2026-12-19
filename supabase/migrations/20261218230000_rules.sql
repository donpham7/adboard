-- Rules and product terms live in the database so compliance managers can change them
-- without a deploy (DATA_MODEL.md §5). Every flag points at a rule; each check run keeps a
-- snapshot of the rules and terms it used.

create type public.rule_kind as enum (
  'banned_phrase', 'required_phrase', 'trigger_companion', 'product_terms', 'ai'
);
create type public.rule_severity as enum ('high', 'medium', 'low');

-- ---------------------------------------------------------------------------
-- rules
-- params by kind:
--   banned_phrase      {"phrases": [text]}                         any phrase present -> flag
--   required_phrase    {"phrases": [text]}                         none present -> flag
--   trigger_companion  {"triggers": [text], "companions": [text], "window": int}
--                      triggers may use the patterns {rate} {payment} {term} {down_payment}
--   product_terms      {"measure": "apr" | "amount"}               compared with product_terms
--   ai                 {}                                          reported by the AI stage only
-- Empty scope arrays mean "applies everywhere".
-- ---------------------------------------------------------------------------
create table public.rules (
  id              text primary key check (id ~ '^[A-Z][A-Z0-9_]{2,63}$'),
  title           text not null check (btrim(title) <> ''),
  regulation      text not null check (btrim(regulation) <> ''),
  citation        text,
  description     text not null check (btrim(description) <> ''),
  suggested_fix   text,
  severity        public.rule_severity not null,
  kind            public.rule_kind not null,
  params          jsonb not null default '{}'::jsonb,
  products        public.product[] not null default '{}',
  channels        public.channel[] not null default '{}',
  content_types   public.content_type[] not null default '{}',
  workspace_kinds public.workspace_kind[] not null default '{}',
  active          boolean not null default true,
  updated_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- coalesce: a missing key makes the comparison null, which a check would let through.
  constraint rules_params_shape check (coalesce(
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
    end, false)
  )
);
create index rules_active on public.rules (active);

-- One row per product. The app checks the shape of `terms`.
create table public.product_terms (
  product    public.product primary key,
  terms      jsonb not null check (jsonb_typeof(terms) = 'object'),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

-- Stamp who changed a rule or terms, and when.
create function private.stamp_editor()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;

create trigger rules_stamp before insert or update on public.rules
  for each row execute function private.stamp_editor();
create trigger product_terms_stamp before update on public.product_terms
  for each row execute function private.stamp_editor();

-- Rules are switched off, never deleted, so old flags keep their rule.
create function private.rules_prevent_delete()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'rules can''t be deleted; switch the rule off instead' using errcode = '42501';
end;
$$;

create trigger rules_no_delete before delete on public.rules
  for each row execute function private.rules_prevent_delete();

-- ---------------------------------------------------------------------------
-- Access: everyone signed in reads them (flags show rule titles); compliance managers edit.
-- ---------------------------------------------------------------------------
create function private.is_compliance_manager()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'compliance_manager', false);
$$;

alter table public.rules enable row level security;
alter table public.product_terms enable row level security;

create policy rules_select on public.rules for select to authenticated using (true);
create policy rules_insert on public.rules for insert to authenticated
  with check (private.is_compliance_manager());
create policy rules_update on public.rules for update to authenticated
  using (private.is_compliance_manager())
  with check (private.is_compliance_manager());

create policy product_terms_select on public.product_terms for select to authenticated using (true);
create policy product_terms_update on public.product_terms for update to authenticated
  using (private.is_compliance_manager())
  with check (private.is_compliance_manager());

-- New tables get Supabase's default grants; narrow them. A rule's key and kind never change.
revoke all on public.rules, public.product_terms from anon;
revoke all on public.rules, public.product_terms from authenticated;
grant select, insert on public.rules to authenticated;
grant update (title, regulation, citation, description, suggested_fix, severity, params,
              products, channels, content_types, workspace_kinds, active)
  on public.rules to authenticated;
grant select on public.product_terms to authenticated;
grant update (terms) on public.product_terms to authenticated;

revoke all on function private.is_compliance_manager() from public;
grant execute on function private.is_compliance_manager() to authenticated, service_role;
revoke all on function private.stamp_editor() from public;
revoke all on function private.rules_prevent_delete() from public;

-- ---------------------------------------------------------------------------
-- Checks keep the rules and terms they ran with; flags point at a real rule.
-- ---------------------------------------------------------------------------
alter table public.check_runs add column rules_snapshot jsonb;

-- ---------------------------------------------------------------------------
-- Starter rules (base data, also in production). Sources: REGULATIONS.md.
-- ---------------------------------------------------------------------------
insert into public.rules
  (id, title, regulation, citation, description, suggested_fix, severity, kind, params,
   products, channels, workspace_kinds)
values
  ('REGZ_TRIGGER_TERM_NO_APR',
   'Payment, term or rate without the APR', 'Reg Z', '12 CFR 1026.24(c)–(d)',
   'A payment amount, repayment period, down payment or rate is stated without the annual percentage rate nearby.',
   'State the APR next to the term, for example "36 monthly payments, 9.99% APR."',
   'high', 'trigger_companion',
   '{"triggers": ["{payment}", "{term}", "{down_payment}", "{rate}"], "companions": ["apr", "annual percentage rate"], "window": 20}',
   '{personal_loan,mortgage_prequal}', '{}', '{}'),

  ('REGZ_CARD_TERM_NO_APR',
   'Card fee or rate without the APR', 'Reg Z', '12 CFR 1026.16(b)',
   'A card rate or fee (including "no annual fee") is mentioned without the ongoing APR nearby.',
   'Add the ongoing APR, for example "No annual fee. 19.99%–29.99% variable APR."',
   'high', 'trigger_companion',
   '{"triggers": ["{rate}", "annual fee", "no annual fee", "no interest", "balance transfer fee"], "companions": ["apr", "annual percentage rate"], "window": 20}',
   '{credit_card}', '{}', '{}'),

  ('REGZ_INTRO_RATE_NOT_LABELED',
   'Promotional rate not labeled "intro"', 'Reg Z', '12 CFR 1026.16(g)',
   'A 0% or promotional rate must be labeled "introductory" or "intro" right next to the rate.',
   'Write "0% intro APR for 15 months, then 19.99%–29.99% variable APR."',
   'high', 'trigger_companion',
   '{"triggers": ["0%", "0 %"], "companions": ["intro", "introductory"], "window": 3}',
   '{credit_card}', '{}', '{}'),

  ('UDAAP_GUARANTEED_APPROVAL',
   'Promises guaranteed approval', 'UDAAP', '12 U.S.C. 5531, 5536; FTC Act §5',
   'Approval depends on the applicant, so promising it to everyone is deceptive.',
   'Say "Check your rate in minutes" or "Approval subject to credit review."',
   'high', 'banned_phrase',
   '{"phrases": ["guaranteed approval", "approval guaranteed", "guaranteed to be approved", "guaranteed approved", "everyone is approved", "everyone gets approved", "100% approval", "can''t be denied", "cannot be denied"]}',
   '{}', '{}', '{}'),

  ('UDAAP_NO_CREDIT_CHECK',
   'Claims there is no credit check', 'UDAAP', '12 U.S.C. 5531, 5536; FTC Act §5',
   'ClearPath reviews credit before lending, so "no credit check" is false.',
   'If you mean prequalification, say "Checking your rate won''t affect your credit score."',
   'high', 'banned_phrase',
   '{"phrases": ["no credit check", "no credit checks", "without a credit check"]}',
   '{}', '{}', '{}'),

  ('FCRA_PREAPPROVED_ON_PREQUAL',
   '"Pre-approved" on a prequalification offer', 'FCRA / UDAAP', '15 U.S.C. 1681m(d)',
   'Prequalification isn''t pre-approval; calling it pre-approved overstates the offer.',
   'Use "prequalified" or "see if you prequalify."',
   'medium', 'banned_phrase',
   '{"phrases": ["pre-approved", "preapproved", "pre approved", "pre-approval", "preapproval"]}',
   '{mortgage_prequal}', '{}', '{}'),

  ('SAFE_NMLS_ID_MISSING',
   'NMLS ID missing', 'SAFE Act', '12 CFR 1008; state licensing rules',
   'Mortgage ads must show the lender''s NMLS ID.',
   'Add "ClearPath Financial, NMLS #2045871."',
   'high', 'required_phrase',
   '{"phrases": ["nmls"]}',
   '{mortgage_prequal}', '{}', '{}'),

  ('FHA_EQUAL_HOUSING_MISSING',
   'Equal Housing statement missing', 'Fair Housing Act', '24 CFR 110',
   'Mortgage ads should include the Equal Housing Lender or Equal Housing Opportunity statement.',
   'Add "Equal Housing Lender."',
   'medium', 'required_phrase',
   '{"phrases": ["equal housing lender", "equal housing opportunity"]}',
   '{mortgage_prequal}', '{}', '{}'),

  ('FTC_PAID_RELATIONSHIP_UNDISCLOSED',
   'Paid relationship not disclosed', 'FTC Endorsement Guides', '16 CFR 255.5',
   'Partner content must say clearly that the partner is paid by ClearPath.',
   'Add near the top: "Advertiser disclosure: we may earn a commission from ClearPath Financial."',
   'high', 'required_phrase',
   '{"phrases": ["advertisement", "advertiser disclosure", "sponsored", "paid partner", "paid partnership", "we may earn", "we earn a commission", "we may be compensated", "compensation"]}',
   '{}', '{}', '{affiliate}'),

  ('CANSPAM_UNSUBSCRIBE_MISSING',
   'No way to unsubscribe', 'CAN-SPAM Act', '15 U.S.C. 7704(a)(3)–(5); 16 CFR 316',
   'Marketing emails need a working unsubscribe option and a postal address.',
   'Add an "Unsubscribe" link and ClearPath''s mailing address in the footer.',
   'medium', 'required_phrase',
   '{"phrases": ["unsubscribe", "opt out", "opt-out"]}',
   '{}', '{email}', '{}'),

  ('TCPA_OPT_OUT_MISSING',
   'No opt-out in a text message', 'TCPA', '47 CFR 64.1200',
   'Marketing texts need opt-out instructions.',
   'End with "Reply STOP to opt out."',
   'medium', 'required_phrase',
   '{"phrases": ["reply stop", "text stop", "stop to opt out", "stop to unsubscribe", "stop to end"]}',
   '{}', '{sms}', '{}'),

  ('REGZ_RATE_NOT_OFFERED',
   'Rate ClearPath doesn''t offer', 'Reg Z', '12 CFR 1026.24(a), 1026.16(a)',
   'Ads may only state rates that are actually available. This rate is outside ClearPath''s current terms.',
   'Use a rate within ClearPath''s current range.',
   'high', 'product_terms',
   '{"measure": "apr"}',
   '{}', '{}', '{}'),

  ('REGZ_AMOUNT_NOT_OFFERED',
   'Loan amount ClearPath doesn''t offer', 'Reg Z', '12 CFR 1026.24(a)',
   'Ads may only state amounts that are actually available. This amount is outside ClearPath''s current terms.',
   'Use an amount within ClearPath''s current range.',
   'medium', 'product_terms',
   '{"measure": "amount"}',
   '{personal_loan}', '{}', '{}'),

  ('UDAAP_MISLEADING_CLAIM',
   'Misleading or unsupported claim', 'UDAAP', '12 U.S.C. 5531, 5536; FTC Act §5',
   'A claim that could mislead a reasonable consumer or that ClearPath can''t back up.',
   'Remove the claim or add the facts that support it.',
   'medium', 'ai', '{}', '{}', '{}', '{}'),

  ('ECOA_DISCOURAGING_LANGUAGE',
   'Language that discourages applicants', 'ECOA / Reg B', '12 CFR 1002.4(b)',
   'Wording or imagery that would discourage people from applying because of a protected trait.',
   'Rewrite so the offer speaks to all eligible applicants.',
   'high', 'ai', '{}', '{}', '{}', '{}'),

  ('FTC_UNSUPPORTED_TESTIMONIAL',
   'Testimonial or review that may not be genuine', 'FTC', '16 CFR 255; 16 CFR 465',
   'Testimonials must reflect real customers'' typical experience, and reviews can''t be fake or bought.',
   'Use a verified customer quote with a "results vary" note, or remove it.',
   'medium', 'ai', '{}', '{}', '{}', '{}');

-- ClearPath's current terms. Made up for this fictional lender; managers edit them in the app.
insert into public.product_terms (product, terms) values
  ('personal_loan', '{
     "apr_ranges": [{"min": 7.99, "max": 35.99}],
     "amount": {"min": 1000, "max": 50000},
     "term_months": {"min": 24, "max": 60},
     "origination_fee_pct": {"min": 0, "max": 8}
   }'),
  ('credit_card', '{
     "apr_ranges": [{"min": 0, "max": 0, "label": "intro"}, {"min": 19.99, "max": 29.99}],
     "intro_months": 15,
     "annual_fee": 0
   }'),
  ('mortgage_prequal', '{
     "apr_ranges": [{"min": 5.25, "max": 8.75}],
     "amount": {"min": 75000, "max": 1500000},
     "nmls_id": "2045871"
   }');

-- Flags now point at a real rule (added after the starter rules exist).
alter table public.flags
  add constraint flags_rule_fk foreign key (rule_id) references public.rules (id);
create index flags_rule on public.flags (rule_id);

-- ---------------------------------------------------------------------------
-- Risk score: severity now comes from rules, so the caller no longer passes it in.
-- ---------------------------------------------------------------------------
drop function public.refresh_risk_score(uuid, jsonb);

create function public.refresh_risk_score(p_submission_id uuid)
returns smallint
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.submission_status;
  v_kind public.workspace_kind;
  v_high integer;
  v_medium integer;
  v_low integer;
  v_score smallint;
begin
  if not private.is_server_or_compliance() then
    raise exception 'only compliance staff or the server can refresh risk scores' using errcode = '42501';
  end if;

  select s.status, w.kind into v_status, v_kind
  from public.submissions s join public.workspaces w on w.id = s.workspace_id
  where s.id = p_submission_id;
  if not found then
    raise exception 'submission % not found', p_submission_id using errcode = 'P0002';
  end if;

  if v_status = 'draft' then
    v_score := null;
  else
    select
      count(*) filter (where r.severity = 'high'),
      count(*) filter (where r.severity = 'medium'),
      count(*) filter (where r.severity = 'low')
    into v_high, v_medium, v_low
    from public.flags f join public.rules r on r.id = f.rule_id
    where f.submission_id = p_submission_id and f.status in ('open', 'confirmed');

    v_score := public.compute_risk_score(v_high, v_medium, v_low, v_kind = 'affiliate');
  end if;

  update public.submissions
    set risk_score = v_score
    where id = p_submission_id and risk_score is distinct from v_score;

  return v_score;
end;
$$;

revoke all on function public.refresh_risk_score(uuid) from public, anon;
grant execute on function public.refresh_risk_score(uuid) to authenticated, service_role;
