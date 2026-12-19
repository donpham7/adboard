# ClearPath Adboard

ClearPath Financial, a fictional online lender, has to get every ad approved by its compliance team before it goes out. Adboard is the tool for that. Marketers and affiliate partners send in their ads: written copy, a web page, an email, a PDF or an image. Adboard checks each one against lending rules, first with fixed rules and then with Claude, and flags the problems. Compliance reviewers work through a queue ordered by risk. They confirm or dismiss each flag, then approve the ad, reject it, or send it back with suggested wording. Everything is built around one number: ads reviewed correctly, per reviewer, per day.

Live at **https://adboard-self.vercel.app**. Logins for each role are provided separately.

## Docs

| Doc | What it covers |
|---|---|
| [PERSONAS.md](PERSONAS.md) | Who uses Adboard and what each person needs |
| [WORKFLOWS.md](WORKFLOWS.md) | Step by step: sending an ad, reviewing it, fixing it, managing rules and people |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How it's built: stack, check pipeline, Claude, security, what's deferred |
| [DATA_MODEL.md](DATA_MODEL.md) | Every table, its rules and who can see what |
| [REGULATIONS.md](REGULATIONS.md) | The lending laws behind the checks |
| [design/DESIGN.md](design/DESIGN.md) | The design system: principles, wording, color, type, components, screens. Tokens are in `design/tokens.css` |

## Pages

| Route | Screen | Who |
|---|---|---|
| `/login` | Email and password sign-in | Everyone |
| `/auth/invite` | Accept an invite and set a password | New users |
| `/` | Sends you to your home page for your role | Everyone |
| `/queue?view=self\|unassigned\|high-risk\|affiliates` | Review queue ordered by risk; start the next review, claim or assign | Compliance reviewer, compliance manager |
| `/workspace/[workspaceId]` | A workspace's submissions | Marketer, affiliate user, compliance |
| `/submissions/[submissionId]` | One ad. **Draft mode** for the people who send it: edit, check for issues, send. **Review mode** for compliance: the content with its flags highlighted, the flags with their threads, versions and Compare, Activity, and the decisions | Everyone |
| `/dashboard` | Throughput for the last 30 days against the 30 before | Compliance manager |
| `/settings` | Members and roles, invites, workspaces, and the **Rules** tab (rules and product terms) for compliance managers | Compliance manager, affiliate manager |

Home by role: reviewers and managers go to `/queue`, marketers to the ClearPath workspace, affiliate users to their own workspace, and affiliate managers to `/settings`. Notifications appear as toasts with an Open button.

## Run it locally

Needs Node 24, pnpm, Docker and the Supabase CLI.

1. `pnpm install`
2. `supabase start`. This project's local stack uses ports 54421–54424, so it can run beside another Supabase project.
3. Copy `.env.example` to `.env.local`. Fill in the Supabase values from `supabase status`, and add an Anthropic API key for the Claude checks.
4. `pnpm dev`, then open http://localhost:3000.

The local database is filled from `supabase/seed.sql`, which creates one login per role. The emails and the shared password are at the top of that file. They exist only locally.

## Checks

| Command | What it runs |
|---|---|
| `pnpm typecheck` | TypeScript |
| `pnpm lint` | ESLint |
| `pnpm test` | Unit tests (Vitest) |
| `supabase test db` | Database tests (pgTAP): access rules, triggers, workflow guards |
| `pnpm test:e2e` | The main workflow end to end in a browser (Playwright), against the local app and database, in your installed Chrome. Starts `pnpm dev` if it isn't running; needs an Anthropic key |

CI runs lint, typecheck and unit tests on every push.

## Deploying

- Vercel builds every push: `main` goes to production, other branches to previews.
- **Push database migrations before the code that needs them:** `supabase db push --remote`.
- **Never push `seed.sql` to the cloud** (no `--include-seed`). Its test logins use a password that's in this public repo.
- **Don't `supabase config push`.** `supabase/config.jsonc` configures only the local stack. The cloud project has sign-ups off, a 12-character minimum password, and the production and preview addresses as redirect URLs.
- Production logins and the base workspaces come from `scripts/bootstrap-production.mts`, run once by the developer: `node --env-file=.env.production.local scripts/bootstrap-production.mts`. It asks for each password at run time and is safe to re-run.
- Example data: `scripts/sample-data/add-sample-data.sql` adds example ads, flags and decisions for the people who already exist, and `remove-sample-data.sql` takes them out. Run them in the Supabase SQL editor after the migrations.

## Not built yet

- Numbered boxes drawn on PDF pages and images. PDFs and images show the words that were read, with the flags highlighted there.
- Folders and a search palette.
- Partner scorecards and audit export.
- Forgot password. Invites are a link the inviter copies and sends.
- Watching approved ads for changes after approval.
