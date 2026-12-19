# ClearPath Adboard — Design

The design system for Adboard. Tokens are in `tokens.css`; logos are in `assets/`.

Adboard is the tool ClearPath Financial's compliance team uses to review marketing before it ships. Reviewers spend all day in it; marketers and affiliate partners visit a few times a week to submit and fix. **None of them are technical.** They are compliance analysts, marketers and partner staff, so the product should read like a well-made office tool, never like a code editor. Everything here serves one number: **assets reviewed correctly, per reviewer, per day**. The look is calm and dense, with graphite on neutral grays and color reserved for meaning. It runs in light mode only, on desktop.

## Principles

- **Throughput first.** Content and flags sit side by side and the decision buttons stay in the header, so a reviewer never scrolls to act. Remove a click before adding a feature.
- **One next step, always filled.** Every reviewer screen has exactly one filled button, and it's the next step: **Start next review** in the queue, **Confirm** on the selected flag, then **Request changes** or **Approve & next**. Each step moves on by itself (to the next flag, then the next submission), so a reviewer never stops to choose what to do.
- **Calm and dense.** Quiet chrome, 13px UI text, 40px rows, hairline borders, no decorative color. Color appears only for **severity, status and selection**.
- **Plain words, familiar pictures.** Labels use everyday language ("Compare with version 1", "Check for issues", "Version 2") and icons show everyday objects. No code fonts, version shorthand ("v2") or developer symbols.
- **Show less, reveal on demand.** Each card and row shows what's needed to decide. Details (full explanation, suggested wording, the conversation) open when you select something.
- **Never color alone.** Every status and severity shows an icon **and** a word (or a numbered marker).
- **Feels instant.** Updates are optimistic and loading uses skeletons, not spinners. Transitions are under 200ms.
- **Modals over side sheets.** Anything that needs input (dismiss reason, request changes, invite, new submission) opens a centered modal.

## Content fundamentals

- **Sentence case everywhere.** That covers buttons, titles, menu items and column headers ("Request changes", not "Request Changes"). Uppercase only for `label` section headings.
- **Verbs on buttons**, naming the outcome: "Approve", "Request changes", "Reject", "Check for issues", "Send for review", "Dismiss flag". Never "OK" or "Yes".
- **Plain first, precise second.** A flag's title says what's wrong in everyday words ("Payment shown without APR", "Lender not named"). The regulation and citation ("Reg Z · 12 CFR 1026.24(d)") sit underneath for reviewers, never as the headline.
- **Explain, then fix.** A flag's explanation says why in one or two sentences a marketer would understand ("When an ad mentions a monthly payment, it must also show the APR and the loan terms, right next to it."). Avoid terms like "trigger term". The suggested wording is copy the submitter can use as is.
- **Address submitters as "you"** and refer to reviewers by name ("Dana requested changes"). No exclamation marks, no emoji, no blame ("This phrase implies guaranteed approval", not "You wrote a misleading claim").
- **Disabled actions say why**, next to the control: "2 flags to review, 1 issue to fix", "Waiting for the check to finish".
- **Empty states give the next action.** "You're all caught up. New submissions land here as they arrive, riskiest first." plus a button when there is something to do.
- **Say it like a person would:**

| Write | Not |
|---|---|
| Version 2 | v2 |
| Changes from version 1 to version 2 | Diff, Compare v1→v2 |
| Check for issues | Run check, Scan |
| Send for review | Submit v3 |
| To review · Fixed · No longer applies | Open · Resolved · Outdated |
| Found by AI review · Added by Dana Reyes | Source: ai · manual |
| High risk · 7 | Risk 7/10 |
| The AI review didn't finish. Try again | AI check failed (attempt 3/3). Retry |
| Started reviewing | Claimed |
- **Numbers:** `$40,000`, `$199/mo`, `4 h 12 min`, `86%`. Relative ages in rows ("2d", "5h"), absolute timestamps on hover.

## Visual foundations

### Color

- Page canvas is `background`. Panels, rows, flag cards and the content pane are `card`, separated by `border` hairlines rather than shadows.
- Body text is `foreground`. Metadata, column headers, timestamps and placeholders are `muted-foreground`. `subtle-foreground` is for non-text marks only (chevrons, idle icons).
- **Graphite (`primary`) is the only accent.** Use one filled primary button per view (Approve, Submit, Save). It also marks the current nav item and outlines the selected flag. Text on it is `primary-foreground`.
- Hover is `accent`; selected rows and the active saved view are `selected`; the sidebar is `sidebar` with `sidebar-accent` for hover and current.
- **Semantic families** (`*-fg` for text and icons, `*-bg` for tints, `*-border`, `*-solid` for marks) map one-to-one onto meaning:

| Meaning | Family | Icon (Lucide) |
|---|---|---|
| High severity · Rejected · Confirmed flag · AI review didn't finish | `danger-*` | `octagon-alert` · `ban` · `circle-dot` · `circle-alert` |
| Medium severity · Changes requested | `warning-*` | `triangle-alert` · `undo-2` |
| Low severity · In review · Checking | `info-*` | `info` · `contrast` (half-filled circle) · `info` |
| Approved · Fixed · Checked | `success-*` | `circle-check` · `check` · `check` |
| Draft · Withdrawn · Dismissed · No longer applies · To review | `muted-foreground` on `muted` | `circle-dashed` · `circle-slash` · `circle-slash` · `history` · `circle` |

- **Risk score (1–10)** is a small tinted chip with the number: 1–3 neutral, 4–6 `warning-*`, 7–10 `danger-*`. On the submission page it also says the band in words ("High risk · 7").
- **Highlights on content:** flagged text gets `highlight-<severity>` behind it, a 2px `<severity>-solid` underline, and a numbered superscript marker that matches the flag card. When its flag is selected it switches to `highlight-<severity>-active` and gains a 2px `ring` outline. Closed flags fade to `highlight-muted` with a dotted underline, and only when "Show closed" is on. PDFs, images, web pages and emails show the words that were read from them, highlighted the same way.
- **Compare (diff):** removed text sits on a red tint (`danger-bg`, `danger-fg`) and is struck through. Added text sits on a green tint (`success-bg`, `success-fg`).

### Type

- **Geist** for everything, including numbers, citations and versions. There is no code font: monospace reads as "for developers". Geist is on Google Fonts; in Next.js load it with `next/font/google`. Use tabular numerals (`font-variant-numeric: tabular-nums`) wherever numbers line up: tables, counts, stats, risk.
- Default UI text is `ui` (13/18). Buttons and row titles are `ui-strong`. Flag explanations and threads are `body` (14/20). The submitted asset itself is `content` (15/24) so copy reads like copy. Page titles are `title-lg`, modal and card titles `title`, meta `caption`, sidebar section headings `label`, dashboard numbers `stat`.

### Spacing, radius, elevation

- Use a 4px grid with the steps `space-1` … `space-12`. Rows are `row-height` (40px) with `space-3` side padding. Flag cards pad `space-4`. Modals pad `space-5`. Page gutters are `space-8`.
- Radii stay small and consistent: `radius-sm` for badges and marks, `radius-md` for controls, `radius-lg` for cards and popovers, `radius-xl` for modals.
- **Borders, not shadows, for structure.** Shadows are only for things that float: `shadow-popover` for menus and toasts, `shadow-modal` for modals, `shadow-sm` for the selected flag card, and `shadow-xs` for inputs.

### Layout

- **App shell:** a `sidebar-width` sidebar. From top to bottom it holds the logo with the company name, To review (compliance only), the workspaces you can see, Reports (Dashboard), then settings and account. The main area fills the rest of the screen.
- **Submission page:** a `header-height` header carries only what identifies the item and decides it: the workspace, title, status, risk, and the decision buttons on the right. Tools about the content (the version menu, who sent it and when) sit in a quiet toolbar right above the content. The content pane flexes, capped at `content-measure` for text, and the flags panel on the right is `flags-panel-width`. Both scroll independently, and the header never scrolls.
- Design for 1280–1920px wide. Below 1280 the flags panel narrows to 360px; phones are not supported.

### Reports

- **Pick the simplest form.** A single number is a stat tile, not a chart. A breakdown by person is a plain table.
- Stat tiles always say what they compare to ("30 days before: 12").

### Motion

- Use `duration-instant` for hover, `duration-fast` with `ease-out` for popovers and selection, and `duration-base` for modals and optimistic row changes.
- Moves are opacity plus 4–8px of translation or scale 0.98→1. Nothing bounces.
- Under `prefers-reduced-motion: reduce`, drop the translation and scale, keep the opacity, and stop the skeleton pulse.

### States

- **Focus:** a 2px solid `ring` with a 2px `card`-colored offset on every interactive element, keyboard only (`:focus-visible`).
- **Loading:** skeleton blocks in `muted` with a gentle pulse, shaped like the content they replace. Never spinners, except a tiny inline one inside a busy button.
- **Error:** an inline banner in `danger-bg` with `danger-fg` text, an icon, the cause in plain words and a "Try again" button. Toasts (Sonner) are for confirmations and notifications.
- **Disabled:** 50% opacity plus a reason. A blocked Approve stays visible and shows the blocker in a `warning` tooltip and inline note.
- **Empty:** a centered icon, one line of `title`, one line of `muted-foreground`, and an optional action.

## Iconography

- **Lucide**, outline, at `icon-sm` (14px) in rows and badges and `icon-md` (16px) in buttons and the sidebar, with stroke width 1.75. Icons inherit `currentColor`.
- **Everyday objects only.** Envelopes, shields, folders, two columns side by side. Never developer symbols: no branches or pull-request arrows, terminals, brackets or command keys.
- **Content types:** Text `type`, Web page `globe`, Email `mail`, PDF `file-text`, Image `image`.
- **Flag sources:** AI review `sparkles`, Added by a person `user`.
- **Severity:** High `octagon-alert` (a stop sign), Medium `triangle-alert`, Low `info`, always followed by the word.
- **Actions:** Approve `check`, Request changes `undo-2`, Reject `ban`, Check for issues `search-check`, Send for review `send`, Comment `message-square`, Write suggested wording `pen-line`.
- **Keyboard shortcuts** exist on the submission page (next and previous flag, confirm, dismiss, clear) but never appear on screen. Confirm and Dismiss name theirs in tooltips.
- No emoji, ever.
- In the app, import icons from `lucide-react`.

## Logo

- The product mark is a graphite (`primary`) rounded square holding a white path that turns into a check: a clear path to approval. The sidebar shows the mark next to the company name; the sign-in and invite pages pair it with the wordmark "Adboard" set in Geist 600. It is drawn for this fictional brand; see `assets/logo-mark.svg` and `assets/logo-wordmark.svg`.

## Tokens

All values are in `tokens.css` as CSS custom properties (oklch), using shadcn/ui's names for the base theme. The hex values below are the originals the contrast checks were run on. Every text pairing passes WCAG AA (4.5:1); `input` borders and chart marks pass 3:1.

### Color

| Token | Hex | oklch | Use |
|---|---|---|---|
| `background` | #f7f7f8 | oklch(97.6% 0 0) | App canvas behind panels: the strip around the content pane and flags panel, page background of queue, dashboard and settings. |
| `foreground` | #18181b | oklch(21.0% 0.006 285.9) | Primary text and icons on background, card, popover, muted, sidebar, selected and every highlight tint (≥11:1 on all of them). |
| `card` | #ffffff | oklch(100.0% 0 0) | Raised surfaces: content pane, flag cards, queue table, modals' body, inputs. |
| `card-foreground` | `{foreground}` |  | Text on card. Same as foreground; kept for shadcn/ui parity. |
| `popover` | #ffffff | oklch(100.0% 0 0) | Menus and the version dropdown. |
| `popover-foreground` | `{foreground}` |  | Text on popover. |
| `primary` | #26262b | oklch(27.1% 0.009 285.8) | Graphite accent. The one filled button per view (Approve, Submit, Save), current nav item marker, selected flag outline. White text on it is 14:1. |
| `primary-hover` | #3a3a41 | oklch(35.1% 0.012 285.8) | Hover and pressed fill for primary buttons. |
| `primary-foreground` | #fafafa | oklch(98.5% 0 0) | Text and icons on primary and primary-hover. |
| `secondary` | #efeff1 | oklch(95.3% 0.003 286.3) | Fill of secondary buttons (Request changes, Compare, Cancel) and segmented-control track. |
| `secondary-foreground` | `{foreground}` |  | Text on secondary. |
| `muted` | #f1f1f3 | oklch(95.9% 0.003 286.3) | Quiet wells: thread composer, citation chips, skeleton base, table header row. |
| `muted-foreground` | #5f5f69 | oklch(48.9% 0.016 285.8) | Secondary text: metadata, timestamps, column headers, placeholder, helper text. Reads ≥5.1:1 on card, background, muted, secondary, sidebar and sidebar-accent. |
| `subtle-foreground` | #85858f | oklch(62.0% 0.015 286.0) | Non-text marks only: inactive icons, chevrons, dividers in breadcrumbs. 3.3:1 on sidebar, 3.6:1 on card — never body text. |
| `accent` | #f0f0f2 | oklch(95.6% 0.003 286.3) | Hover fill for rows, menu items, ghost buttons. |
| `accent-foreground` | `{foreground}` |  | Text on accent. |
| `selected` | #e6e6eb | oklch(92.6% 0.007 286.3) | Selected row in queue / workspace lists, active menu item under keyboard focus, active saved view. |
| `border` | #e4e4e8 | oklch(92.0% 0.005 286.3) | Hairlines between panels, rows, card edges. Decorative separation only. |
| `input` | #8a8a94 | oklch(63.7% 0.015 286.0) | Borders of text inputs, selects and checkboxes — 3.4:1 on card, 3.2:1 on background, so controls are findable without color. |
| `ring` | #26262b | oklch(27.1% 0.009 285.8) | Keyboard focus: 2px solid ring with a 2px card-colored gap (≥13:1 on every surface). |
| `scrim` | `rgba(24, 24, 27, 0.32)` |  | Backdrop behind modals. |
| `sidebar` | #f3f3f5 | oklch(96.5% 0.003 286.3) | App shell sidebar background. |
| `sidebar-foreground` | `{foreground}` |  | Nav item labels on sidebar and sidebar-accent. |
| `sidebar-accent` | #e7e7ea | oklch(92.9% 0.004 286.3) | Hover and current item fill in the sidebar. |
| `sidebar-border` | #e4e4e8 | oklch(92.0% 0.005 286.3) | Sidebar right edge and section dividers. |
| `danger-fg` | #b1261b | oklch(49.7% 0.177 29.5) | Text and icons for High severity, Rejected, Confirmed, Check failed. 5.9:1 on danger-bg, 6.6:1 on card. |
| `danger-bg` | #fdeeec | oklch(96.0% 0.017 26.6) | Tint behind danger badges and the AI-failed / error banners. |
| `danger-border` | #f2bcb6 | oklch(84.2% 0.063 25.8) | Border of danger badges and banners (decorative; meaning is carried by icon + word). |
| `danger-solid` | #c9302c | oklch(55.1% 0.190 27.2) | High-severity marks: highlight underline and number tag, destructive button fill (white text 5.3:1). |
| `warning-fg` | #8a4b06 | oklch(47.9% 0.111 58.9) | Text and icons for Medium severity and Changes requested. 6.2:1 on warning-bg. |
| `warning-bg` | #fdf3e3 | oklch(96.8% 0.024 79.7) | Tint behind warning badges and the approve-blocked notice. |
| `warning-border` | #edcf9e | oklch(86.8% 0.072 79.7) | Border of warning badges and banners. |
| `warning-solid` | #a35d09 | oklch(54.7% 0.124 61.4) | Medium-severity marks: highlight underline and number tag. White numerals on it 5.1:1. |
| `info-fg` | #2453a6 | oklch(45.8% 0.144 260.8) | Text and icons for Low severity, In review, check running. 6.5:1 on info-bg. |
| `info-bg` | #edf2fc | oklch(96.0% 0.014 264.5) | Tint behind info badges and the check-running banner. |
| `info-border` | #bccbee | oklch(84.2% 0.052 267.0) | Border of info badges and banners. |
| `info-solid` | #3a66c4 | oklch(53.0% 0.155 263.2) | Low-severity marks: highlight underline and number tag. |
| `success-fg` | #1b6b3f | oklch(46.9% 0.104 154.5) | Text and icons for Approved, Resolved, Check done. 5.8:1 on success-bg. |
| `success-bg` | #e9f5ee | oklch(95.9% 0.016 160.6) | Tint behind success badges and toasts. |
| `success-border` | #b4dcc4 | oklch(85.9% 0.053 158.7) | Border of success badges. |
| `success-solid` | #23784a | oklch(51.0% 0.109 155.3) | Approve-confirmed toast icon. White text on it 5.4:1. |
| `highlight-high` | #fbe1de | oklch(93.0% 0.029 25.6) | Background of content text flagged High. Paired with a 2px danger-solid underline and a numbered marker. |
| `highlight-high-active` | #f6c6c0 | oklch(86.7% 0.056 26.5) | The same highlight while its flag is selected or hovered. |
| `highlight-medium` | #fbe9c8 | oklch(94.0% 0.047 82.7) | Background of content text flagged Medium, with a 2px warning-solid underline. |
| `highlight-medium-active` | #f5d49a | oklch(88.4% 0.083 81.3) | The same highlight while its flag is selected or hovered. |
| `highlight-low` | #dfe8f9 | oklch(92.9% 0.025 263.3) | Background of content text flagged Low, with a 2px info-solid underline. |
| `highlight-low-active` | #c3d3f3 | oklch(86.5% 0.048 264.3) | The same highlight while its flag is selected or hovered. |
| `highlight-muted` | #ececef | oklch(94.4% 0.004 286.3) | Text whose flag is Dismissed, Resolved or Outdated, when 'show closed' is on: dotted subtle underline, no severity color. |
| `diff-del-bg` | #fbe3e0 | oklch(93.4% 0.027 26.2) | Removed text in version Compare. Always struck through as well. |
| `diff-del-fg` | #9d1f15 | oklch(45.4% 0.163 29.5) | Removed text color on diff-del-bg (6.5:1). |
| `diff-ins-bg` | #dff2e6 | oklch(94.4% 0.026 158.2) | Inserted text in version Compare. Always underlined as well. |
| `diff-ins-fg` | #175c36 | oklch(42.2% 0.093 154.6) | Inserted text color on diff-ins-bg (6.9:1). |
| `chart` | #55555e | oklch(45.3% 0.015 285.8) | Bars and columns in report charts (one series, one color). 7.4:1 on card. |
| `chart-hover` | #2f2f35 | oklch(30.8% 0.011 285.8) | A hovered or focused bar or column. |
| `chart-muted` | #8e8e97 | oklch(65.0% 0.013 286.0) | A bar that is different in kind, such as Unassigned among reviewers. 3.3:1 on card, enough for a graphic. |

### Type

Geist (Google Fonts, `next/font/google`), one family for everything. Tabular numerals wherever numbers line up.

| Style | Size / line | Weight | Use |
|---|---|---|---|
| `stat` | 28px / 32px | 600 | Dashboard numbers. Tabular numerals. |
| `title-lg` | 20px / 28px | 600 | Page titles: submission title, workspace name, Dashboard. |
| `title` | 15px / 22px | 600 | Modal titles, card headings, flag rule title. |
| `content` | 15px / 24px | 400 | The submitted asset's text in the content pane (rich text, email, URL extract) — roomier so reviewers can scan copy. |
| `body` | 14px / 20px | 400 | Flag explanations, thread comments, modal body, settings copy. |
| `ui` | 13px / 18px | 400 | Default UI text: queue rows, sidebar items, menus, inputs, table cells. |
| `ui-strong` | 13px / 18px | 500 | Buttons, row titles, active nav item, tab labels. |
| `caption` | 12px / 16px | 400 | Badges, timestamps, helper text, activity feed meta. |
| `label` | 11px / 16px | 500 | Uppercase section labels in the sidebar and flags panel group headers. Use sparingly. |
| `number` | 12px / 16px | 600 | Risk score, flag numbers on highlights and cards, counts. Same font as everything else, with tabular numerals so columns line up. |

### Spacing, radius, size, elevation, motion

- Spacing: `space-1` 4px, `space-2` 8px, `space-3` 12px, `space-4` 16px, `space-5` 20px, `space-6` 24px, `space-8` 32px, `space-12` 48px.
- Radius: `radius-sm` 4px, `radius-md` 6px, `radius-lg` 8px, `radius-xl` 12px, `radius-full` 9999px. shadcn's `--radius` is set to 0.5rem (= `radius-lg`); its derived `--radius-sm/md/xl` come out at 4.8/6.4/11.2px, so the `@theme` block in `tokens.css` pins them to the exact values.
- Sizes: `control-sm` 28px, `control-md` 32px, `row-height` 40px, `header-height` 52px, `sidebar-width` 240px, `flags-panel-width` 400px, `content-measure` 680px, `icon-sm` 14px, `icon-md` 16px.
- Elevation: `shadow-xs`, `shadow-sm`, `shadow-popover`, `shadow-modal`. Borders do the structural work; shadows only for things that float.
- Motion: `duration-instant` 80ms, `duration-fast` 140ms, `duration-base` 200ms, `duration-slow` 1400ms; easing `ease-out` cubic-bezier(0.2, 0.8, 0.2, 1), `ease-in-out` cubic-bezier(0.4, 0, 0.2, 1), `ease-in` cubic-bezier(0.4, 0, 1, 1). Motion (framer) transitions should read the same numbers.

## Components

How each component looks and behaves. In the app they are shadcn/ui (Base UI) components styled with the tokens above, plus small components in `components/`.

### Actions

#### Button

Every action in Adboard: the decision buttons, flag actions, modal confirms and toolbar icons.

**Props:** `variant` = `primary` | `secondary` | `outline` | `ghost` | `danger-ghost` | `destructive` (default `secondary`); `size` = `default` (32px) | `sm` (28px), plus smaller and icon-only sizes; `disabled`; plus the usual button props. Children are the label, with an optional Lucide icon first; for an icon-only button pass `aria-label`.

- **One `primary` per view**, for the thing the screen is for: Approve, Send for review, Create draft, Save.
- `secondary` is for the other real choices (Request changes, Confirm, Check for issues). Use `outline` on busy surfaces (toolbars, banners), `ghost` for low-weight actions inside cards (Dismiss, Comment, Reopen).
- **Reject** in the header is `danger-ghost`. The red fill `destructive` appears only as the confirm button inside a destructive modal (Reject, Cancel invite).
- Labels are a verb in sentence case that names the outcome in everyday words: "Send for review", not "Submit v3"; "Compare with version 1", not "Diff". No keyboard hints on buttons.
- **Disabled buttons always come with a visible reason** nearby. A blocked Approve uses `DecisionButtons`, never a bare disabled button.
- A busy button keeps its place and says what's happening ("Sending…", "Checking…"). A tiny inline spinner inside a busy button is the only spinner allowed.

#### DecisionButtons

The three review decisions (Reject, Request changes, Approve), always top right in the submission header, with the reason when one is unavailable.

**Props:** `state` (which button is filled, and why Approve or Request changes is locked), `hasNext` (there's another item in the queue: Approve reads "Approve & next"), `busy`, `onApprove`, `onRequestChanges`, `onReject`.

- **The filled button is always the next step.** While flags wait for review, no decision is filled: the next step is the selected flag's Confirm. Once every flag is reviewed and some are confirmed, **Request changes** fills. Once every flag is closed, **Approve & next** fills.
- **Approve is blocked** while any flag is To review or Confirmed, or while a check is running. The `lock` chip says what's left in plain words ("2 flags to review, 1 issue to fix", "Waiting for the check to finish").
- **Request changes** needs every flag reviewed and at least one confirmed. Its modal lists the confirmed flags that will go back (each already carries its explanation and suggested wording), takes an optional note, and ends with "Send and open next".
- Every decision is saved right away, opens the next item in the reviewer's queue and shows a confirmation toast. Reject opens a modal first.
- Never hide a decision. A disabled button that explains itself teaches the rules.

### Forms

#### Field

A label, a control, then a hint or an error. Wraps `Input`, `Textarea` and `NativeSelect`.

**Props:** `label`, `htmlFor`, `hint`, `error` (replaces the hint and adds an icon), `optional`; children are the control.

- Controls are 32px tall with `radius-md`, a `card` fill and an `input` border (3.4:1, findable without color). Focus is the 2px `ring`.
- Labels sit above controls, in sentence case, with no colons. Hints explain consequences ("Reviewers see this in their queue").
- Errors appear on submit, never while typing. Say how to fix it.
- Body-length input (comments, reasons) uses `Textarea` at 14/20.

#### ChoiceGroup

A row of selectable cards for a small, important choice. Its main use is "What are you sending?" in the New submission modal.

- Use it for 2–5 options that deserve a one-line explanation. Use a select for longer lists (product, channel).
- The selected card gets a darker border and a light gray fill. Arrow keys move between cards (radio buttons underneath).

### Status and severity

#### StatusBadge

The submission's lifecycle status: Draft, In review, Changes requested, Approved, Rejected or Withdrawn.

**Props:** `status` = `draft` | `in_review` | `changes_requested` | `approved` | `rejected` | `withdrawn`; `plain` (boolean).

- The **pill** (tinted) goes in the submission header. Use `plain` (icon + word, no fill) in table rows to keep lists calm.
- The icon and word always appear together, never color alone: `circle-dashed` Draft, half-filled circle In review, `undo-2` Changes requested, `circle-check` Approved, `ban` Rejected, `circle-slash` Withdrawn.
- The colors follow the semantic families: In review is `info-*`, Changes requested `warning-*`, Approved `success-*` and Rejected `danger-*`. Draft and Withdrawn are neutral.

#### SeverityBadge

How serious a flag is: High, Medium or Low, always as a familiar warning icon plus the word.

**Props:** `severity` = `high` | `medium` | `low`; `plain` (boolean).

- Icons everyone already knows: `octagon-alert` (stop sign) for High, `triangle-alert` for Medium, `info` for Low. Shape and word carry the meaning without color.
- Use `plain` (colored icon and word, no fill) inside flag cards, the flags panel summary and the rules list. Queue rows show a plain total instead.
- Order is always High, Medium, Low.

#### FlagStatusBadge

Where a single flag stands, in words a marketer understands: To review, Confirmed, Fixed, Dismissed or No longer applies.

**Props:** `status` = `open` | `confirmed` | `resolved` | `dismissed` | `outdated` (the data names stay; only the labels are friendly).

- **To review** is a white chip with an `input` border, meaning a reviewer still has to decide.
- **Confirmed** is `danger-*`: a real issue the submitter must fix. Confirmed still blocks Approve.
- **Fixed** is `success-*`. **Dismissed** is neutral and always carries a reason. **No longer applies** is neutral with a `history` icon, set automatically when the flagged words are gone in a newer version.
- Only compliance staff change a flag's status. Submitters see the badge read-only.

#### SourceTag

Where a flag came from: the AI review, or a person who added it.

- Quiet by design: `muted-foreground`, 12px, icon plus words (`sparkles` "AI review", `user` "Added by Dana Reyes").
- Flag cards show it only for AI and person-added flags. Rule checks are the default, so they go unlabeled.
- Never color the source. Reviewers weigh flags by severity, not by origin.

#### RiskScore

The submission's 1–10 risk score, computed from its open flags. It orders the queue.

**Props:** `score` (1–10, or empty when not scored yet, shown as "—"); `label` (adds the band in words: "High risk | 7").

- A small tinted chip with the number. Bands: **1–3** Low risk (neutral), **4–6** Medium risk (`warning-*`), **7–10** High risk (`danger-*`).
- The submission header uses `label`, so the number never appears without its meaning. Queue rows use the bare chip, with "High risk (7 out of 10)" in its tooltip.

#### CheckStatus

The state of the automatic check for issues (rule checks first, then the AI review): checking, checked, or the AI review didn't finish.

- **Checking** is an `info` banner at the top of the flags panel ("Checking for issues…") with one sentence on what's happening. People can keep reading; the flags appear together when it finishes.
- **Didn't finish** is a line at the top of the flags panel that says what still works: the rule check flags are ready, using each rule's general wording, so review can go on. It offers "Try again". The AI retries on its own up to 3 times before this appears.
- While running, Approve is blocked (see `DecisionButtons`).

### Review

#### NextUp

The review queue's one call to action: the next submission to review, why it's next, and a button to start it.

**Props:** `item` (`{ id, risk, title, workspace, version, overdue, reason }`, or null when nothing is waiting for you), `unassigned` (count, offered when empty), `doneText`.

- Sits at the top of the queue, above the table. It holds the page's only filled button, **Start next review**, which opens the item and assigns it to you.
- Under the title: why it's next ("Overdue, waiting 3 days" in red with a clock, then a plain reason such as "High risk, 2 flags to review").
- Empty: a green check, "You're all caught up", and **Take the next unassigned (7)**, so a reviewer never has to go looking for work.
- The next item is the top of the queue's order: overdue first, then riskiest, then oldest.

#### FlagCard

One compliance issue in the flags panel: what's wrong in plain words, why it matters, better wording, and the conversation about it.

**Props:** `flag`, `selected` (the selected card is expanded), `onSelect`, `showStatus`, `actions` (`onConfirm`, `onDismiss`, `onReopen`, for reviewers), `threads`, `onReply`, `replyHint`, `wording` (reviewers writing suggested wording), `wordingUse` (submitters using it), `gone`.

- **Reopen** puts a dismissed or confirmed flag back to To review (and clears the dismiss reason). A flag that no longer applies can't be reopened; the system sets that state.
- **Collapsed** (every card that isn't selected): number tag · title · status · one meta line (severity icon and word · regulation · source, only for AI or person-added flags) · the flagged words · the explanation cut to two lines · actions. That's enough to scan and decide.
- **Expanded** (the selected card): the full explanation, the suggested wording, the citation, and the conversation with a reply box. Only one card is expanded at a time, so the panel never turns into a wall of text.
- Titles say what's wrong in everyday words ("Payment shown without APR", "Lender not named"), not rule IDs. The citation is there for reviewers but never the headline.
- **Review mode** (compliance): To review shows Confirm and Dismiss. On the selected card Confirm is the filled button, since it's the next step. Confirming, or dismissing through the reason dialog, selects the next flag to review on its own; C and D are the shortcuts, shown in tooltips.
- A flag carried over from an earlier version says "First found in version 1" in its meta line, so re-reviews can tell old issues from new ones. **Draft mode** (submitters): for written copy, the suggested wording is already in the editor when the ad comes back, with "Put back the original" and "Use this wording"; status is read-only.
- Closed flags (Fixed, Dismissed, No longer applies) collapse to a single line on `background`, hidden behind "Show closed".
- Threads are public to the submitter, including affiliates; there are no private notes. Say so in the composer placeholder when an affiliate is on the submission.
- Never use a colored left border to mark severity. The number tag and severity icon do that.

#### Highlight

Flagged text inside the submitted content (the copy, or the words read from a web page, email, PDF or image): a tint, an underline and a numbered marker that links to its flag card.

- Rest: `highlight-<severity>` behind the text, a 2px `<severity>-solid` underline, and a superscript number tag in the severity solid.
- **Active** (its flag is selected): `highlight-<severity>-active` plus a 2px `ring` outline, and the number tag turns `primary`. Selection syncs both ways within `duration-fast`.
- **Closed** flags show only when "Show closed" is on: `highlight-muted` with a dotted underline.
- In review mode, selecting any text offers "Add flag" in a small button anchored to the selection.

#### Diff

An inline red and green comparison: what changed between two versions of a submission.

**Props:** `parts` (the words, each same, removed or added), `from` and `to` (version numbers), `closeHref` (back to the version on its own).

- Removed text sits on a red tint (`danger-bg`, `danger-fg`) and is **struck through**. Added text sits on a green tint (`success-bg`, `success-fg`).
- Compare is word-level and inline in the content pane (not side by side), for every content type: it compares the words read from each version.
- Pick "Compare with version 1" from the version menu to see the changes, in a box titled "Changes from version 1 to version 2"; "Stop comparing" goes back. Flags whose wording is gone are marked "No longer applies", and decisions stay available.

### Lists and data

#### QueueTable

The review queue: one 40px row per submission. Overdue work comes first, then the riskiest, then the oldest. Reviewers live here.

- **Columns:** Risk · Submission (title, then workspace and "version 2") · Product · Flags ("3 flags", with a red stop-sign icon when any is high; the split by severity is in the tooltip) · Assignee · Waiting.
- **Overdue** rows (waiting past the 2-day goal) show a red clock and the age, with "overdue" for screen readers, and sort to the top.
- The usual way in is the `NextUp` card's "Start next review" above the table; rows stay clickable for anyone who wants to choose. After a decision, the next item opens.
- Unassigned rows say "No one yet" with a **Claim** button.
- Use `card` rows inside a `radius-lg` bordered table on `background`. The header row is 32px on `background`. Ages use tabular numerals.
- Loading shows skeleton rows. When the queue is empty, the `NextUp` card says "You're all caught up" and offers the next unassigned item.

#### ActivityFeed

The per-submission history (the Activity tab), drawn from the append-only audit log.

**Props:** `items` (`[{ icon, who, text, detail, time }]`).

- Oldest at the top, with a hairline timeline. Names are weight 500 and times are `muted-foreground` (absolute on hover).
- Every change appears, written as a sentence: sent, check results, started reviewing or assigned, flag confirmed, dismissed (with the reason), fixed or no longer applies, replies, decisions. Nothing is editable or deletable.

#### Avatar

A person's initials: assignee in queue rows, thread authors, people in settings and on the dashboard.

**Props:** `name`; `size` = `sm` (20px, default) | `md` (24px).

- Neutral only (`selected` fill), never a rainbow of colors: color is reserved for meaning.

#### StatTile

One headline number with its label and what it compares to. Used in a row of four at the top of the dashboard.

**Props:** `label`, `value` (already formatted, such as "4 h 12 min" or "62%"), `compare`, `detail`.

- The label says what the number is in plain words ("Approved first time", not "FTAR").
- The comparison always names what it compares to ("30 days before: 12"). `detail` says in one line what the number counts.
- Values use the regular figures at 28px. Show "None yet" when there's no data, never 0% for "nothing yet".

### Navigation and app shell

#### Sidebar

The app shell's left rail: who you're working for, saved views, workspaces, reports, settings and account.

- `sidebar-width`, `sidebar` background, 28px items, `sidebar-accent` for hover and current (current is also weight 500 with a `foreground` icon).
- **Order:** the logo with the company name → To review (compliance only: My queue, Unassigned, High risk, From partners, with counts) → Workspaces (every workspace you can see) → Reports (Dashboard; compliance manager only) → bottom: Settings (compliance manager and affiliate manager only), account.
- Partner users see only their workspace: the top shows their partner name.
- Section labels use the `label` style. Counts are `muted-foreground` with tabular numerals.

#### Breadcrumbs

The workspace a submission belongs to, left of the title in the submission header ("LoanCompareSite › Spring personal loan email").

- A `muted-foreground` link back to the workspace, then a `chevron-right` separator. It hides on narrower screens so the title and decisions keep their room.
- The page title is never part of the breadcrumb. It sits after the chevron in the `title` style.

#### Tabs

Underline tabs that switch a panel's view, such as Flags | Activity on the submission page, People | Workspaces | Rules | Product terms in Settings, and the status tabs on a workspace page.

- The active tab is `foreground` with a 2px `primary` underline; inactive tabs are `muted-foreground`. Counts appear as small gray numbers.
- Use two to four tabs. Never nest them. Don't use tabs to switch between main pages: that's the sidebar's job.

#### Menu

A popover list of actions or options. It powers the version menu, the reviewer menu on the submission page, a draft's "More actions" menu and the account menu.

- 30px items, `radius-md`, hover and keyboard-active rows use `selected`. The panel is `popover` with `radius-lg` and `shadow-popover`, entering at `duration-fast`.
- **Version menu** ("Version 2"): newest first, the latest marked "Latest", then "Compare with version 1". Always write "Version 2", never "v2".
- Destructive items (Delete draft) go last, in `danger-fg`, after a separator.

#### Logo

The Adboard mark: a graphite rounded square holding a path that turns into a check. The sidebar shows the mark next to the company name; the sign-in and invite pages show it with the "Adboard" wordmark.

**Props:** `size` (px, default 24); `wordmark` (adds "Adboard" in Geist 600); `textClassName`.

- The mark draws in `primary` and `primary-foreground`, so it follows the tokens. Standalone SVGs are `assets/logo-mark.svg` and `assets/logo-wordmark.svg`.
- Minimum size is 16px. Clear space equals a quarter of its size. Don't recolor it, outline it or put it on a busy background.
- The wordmark is plain type. Don't redraw it as outlines.

### Overlays

#### Modal

A centered dialog for anything that needs input before it happens: dismiss reason, request changes, reject, invite, new submission. Adboard prefers modals to side sheets.

- **Esc** closes. Focus lands on the first field. On a destructive modal with no field, focus lands on the safe choice instead ("Keep invite").
- Title is a question or a verb phrase ("Dismiss flag 3?", "Request changes"). The confirm label repeats the verb ("Dismiss flag", "Send and open next"), never "OK".
- 480px wide (640px for New submission), `radius-xl`, `shadow-modal`, `scrim` backdrop. It enters with `duration-base` and `ease-out` (fade plus 6px rise, opacity only under reduced motion).
- The footer: Cancel (ghost), then confirm (primary, or destructive for Reject).
- **Request changes** lists the confirmed flags (read-only) and an optional note. **Reject** requires a reason.

#### Tooltip

A small graphite label shown on hover or focus. It explains, never instructs.

- Use it for icon-only buttons, truncated titles, exact times, the reason behind a disabled control, and keyboard shortcuts, which never appear on screen otherwise.
- Never put essential information only in a tooltip. A blocked Approve also shows its reason inline.
- Graphite fill, white text at 12/16, `radius-md`.

#### Toast

A Sonner toast, bottom right, for confirmations and notifications. Never for errors that need action.

- Decisions are saved as soon as they're made and confirmed with a toast; there's no Undo. Actions that need a reason (Reject, Dismiss flag) ask for it in a dialog first.
- New notifications (assigned to you, ready for review, changes requested, approved, rejected, new reply) arrive as toasts with an **Open** button that goes to the submission.
- `shadow-popover`, `radius-lg`, enter with `duration-base` and `ease-out`.
- Errors that block work go in a `Banner` in the affected pane instead.

### Feedback: empty, loading, error

#### EmptyState

What a list or pane shows when there is nothing in it: an icon, one line of title, one line of explanation and an optional action.

**Props:** `icon` (a Lucide icon), `title`, `description`, `action` (a Button).

- Say why it's empty and what happens next. Examples: "You're all caught up", "No issues found in this version", "Nothing in this workspace yet. Start with New submission."
- Calm, no illustrations: a 40px bordered icon tile on `card`.
- Filtered-to-empty is different from truly empty: say how to see everything ("Try All to see everything in this workspace").

#### Skeleton

Gray placeholder blocks in the shape of the content that is loading. Adboard uses skeletons instead of spinners.

**Props:** `className` sets the size and shape.

- Match the real layout: queue rows, stat tiles and table rows each have their own skeleton arrangement.
- `muted` base with a gentle pulse; under reduced motion the pulse stops and the blocks stay.

#### Banner

An inline message at the top of a pane: a check running, every flag reviewed, a note from the reviewer, load errors.

**Props:** `tone` = `info` | `warning` | `danger` | `success` | `neutral`; `title`; children (description); `action` (usually a small Button).

- The tone fills (`*-bg` with `*-border`) and the icon carry meaning. The title is `foreground` 500; the description is `muted-foreground`.
- Banners belong to the pane they describe (the content pane or the flags panel), never page-wide.
- Errors say what happened, in plain words, and offer the way out (Try again, Upload again). Never show error codes or technical terms.
- Banners aren't dismissible when they describe a state the user must resolve.

## Screens

### /submissions/[id] (review mode)

The submission page in review mode, the heart of the product. A reviewer gets through it as one loop, and the filled button always shows the next step.

**The loop:** Start next review (queue) → the page opens on the first flag to review → **Confirm** (filled on the selected card) or **Dismiss** (with a short reason) → the next flag is selected automatically → once every flag is reviewed, **Request changes** fills (or **Approve & next** if every flag is closed) → the decision is saved and the next submission opens, with a confirmation toast.

- **Header:** the workspace, title, status, "High risk · 7", who's reviewing it, and the decisions on the right. A chip says what's left ("1 flag to review, 2 issues to fix").
- **Re-reviews:** flags carried over from an earlier version say which version they were first found in. "Compare with version 1" in the version menu shows the changes: removed words struck through, new words in green.
- **Toolbar** above the content: the version menu, who sent it and when, and a link to the original page or file.
- **Flags panel:** "Reviewed 1 of 3" with a progress bar, then the flags to review (only the selected one expanded), then closed flags behind "Show closed". When every flag is reviewed, a green note at the top names the next step.
- **Dismiss** asks for a short reason, which the submitter sees. **Request changes** lists the confirmed flags going back (each already explains the problem and the fix), takes an optional note, and ends with "Send and open next".
- **Keyboard:** J/K move between flags, C confirms, D dismisses, Esc clears the selection. Only C and D are named, in the Confirm and Dismiss tooltips.
- **States:** Reviewing, Checking (flags appear together when the check finishes), AI review didn't finish (rule flags still usable), Dismissing a flag, All flags reviewed, Requesting changes, Ready to approve, Opening the next one (skeleton plus confirmation toast).

### /queue

The review queue: the reviewer's home. A saved view (My queue, Unassigned, High risk, From partners) of submissions, overdue first, then riskiest.

- **Up next** (`NextUp`) sits at the top: the next submission, why it's next ("Overdue, waiting 3 days", "High risk, 2 flags to review") and the page's one filled button, **Start next review**. It opens the item and assigns it to you. This is the main way in; the table is for when you want to choose.
- **Header:** the view name and one quiet line: "4 waiting · Overdue first, then riskiest."
- **Rows** come from `QueueTable`: risk chip, title with workspace and version, product, a plain flag count, assignee (or "No one yet" with Claim) and how long it has waited. Overdue rows show a red clock. Click a row to open it.
- **States:** Loaded, Loading (skeleton rows), and Empty: "You're all caught up" with **Take the next unassigned (7)**, so a reviewer never goes looking for work.

### /submissions/[id] (draft mode)

The submission page in draft mode, for marketers and partner staff: edit, check for issues, fix, send. Shown here after a reviewer asked for changes to version 2.

- **Header:** the workspace, title, status, "Editing version 3", product and channel, **Check for issues** (secondary) and **Send for review** (primary). A first draft also has a "More actions" menu with Delete draft. Sending is never blocked by flags (the reviewer decides), only while its words are still being read.
- **Editor** (Tiptap) holds the content directly, with the same highlights as review mode so submitters see exactly what was flagged.
- **No banner for "changes requested".** The status badge says it, and the flags panel says who asked and what to do ("Dana Reyes requested changes on version 2. Their suggested wording is already in your copy and marked."), with the reviewer's note if there is one.
- **Flags panel** is titled "To fix" and lists confirmed flags as `FlagCard` in `draft` mode, written for a marketer: plain titles, a plain category instead of a legal citation. When the ad comes back, each flag's suggested wording is already in the copy, marked, and the card says "In your copy now" with "Put back the original". That label is only on screen: submitters can reply but can't change a flag's status. The flag's real status changes when the next version is checked (the flagged words are gone, so it becomes "No longer applies") or a reviewer marks it fixed.
- **Check for issues** results show in an "Issues" panel that only the submitter sees ("Checked at 3:14 pm. Only you see this; compliance checks again when you send it.").
- **States:** Changes requested, Checking, and Ready to send.
- Address the submitter as "you". Say who sees a reply in the reply box's placeholder, not in a banner.

### New submission modal

The New submission modal, opened from a workspace page by anyone who writes marketing (marketers and partner users).

- **Modal** (640px) collects Title, "What are you sending?" (`ChoiceGroup`: Write or paste copy, Web page, Email, PDF, Image), Product and "Where it will run", then one sentence on what comes next ("You'll upload the PDF on the next screen."). It confirms with "Create draft" and opens the draft, where the content goes in.
- The description sets expectations in one sentence: nothing goes to compliance until you send it.

### /workspace/[id]

One workspace's page: here, the partner LoanCompareSite as a compliance reviewer sees it. A partner user sees the same page for their own workspace, with "New submission" in the header.

- **Header:** a building icon, the workspace name, a "Partner" tag for partner workspaces, and how many people are in it ("5 people").
- **Tabs** filter by status (All, In review, Changes requested, Approved) with counts.
- **Rows:** type icon and name, status, version, last update, and the person who sent it. Compliance staff don't see drafts: nothing goes to compliance until it's sent.
- **States:** Loaded; Loading (skeleton rows); Empty, with copy that says where new work will appear; Nothing with this status, which suggests All.

### /dashboard

The compliance manager's view of the team: how much is waiting and how fast decisions happen, over the last 30 days next to the 30 days before.

- **Four stat tiles:** Ads reviewed, Median time to decision, Approved first time, Waiting now. Each says what it compares to ("30 days before: 12") and, in one line, what it counts.
- **By reviewer** lists each reviewer's decisions and median time to a decision over the last 30 days.
- **States:** Loaded; Loading (skeleton tiles and rows in place); No decisions yet (the Waiting now tile and one plain sentence); Couldn't load, which asks you to reload the page.

### /settings

The one settings page, kept deliberately simple: it isn't the focus of the product. Only the compliance manager and affiliate manager see it. Both get People and Workspaces; the compliance manager also gets Rules and Product terms.

- **People:** everyone with access: name and email, role, workspaces. Roles are plain text (no inline role editing). Below the table, "Waiting to accept" lists open invites with **Copy link** and **Cancel**.
- **Invite person** opens a small modal: one email, a role (the compliance manager picks a staff role; the affiliate manager invites partner users), and for partner users their workspace. It ends by showing the invite link with **Copy link**; the inviter sends it themselves (there's no invite email yet). The link works for 24 hours; a new one can be copied any time while the invite is waiting.
- **Workspaces:** the ClearPath workspace and one per partner, with who's in each. **New partner workspace** and **Add person** (an existing user, picked from a list) are the only actions.
- **Rules:** suggested rules from problems reviewers flagged as "Something else", then every rule the check uses, each with Switch off or Switch on (rules are never deleted). **Add rule** sits in the header.
- **Product terms:** what ClearPath offers for each product. Rules flag any rate or amount outside these.
- **States:** each tab loaded, Loading (skeleton rows).

### /login and the accept-invite page

Sign in (/login) and accepting an invite (/auth/invite). Adboard is invite-only, so there is no sign-up link. The footer says how to get access.

- **Sign in:** work email, password (with a show/hide button), one full-width primary button. No "Forgot password?" yet.
- **Wrong password:** a banner that doesn't say which field was wrong, and the password field marked invalid.
- **Too many attempts:** "Too many attempts. Wait a few minutes and try again." (Supabase limits sign-in attempts; don't promise an exact number or time.)
- **Accept invite:** kept simple: the email, role and workspace (read-only), your name, and a new password with one live check (at least 12 characters). It doesn't show who invited you.
- **Invite link expired** (it works for 24 hours: "Ask the person who invited you for a new link"), and **Can't reach**, a banner that says the problem is on our side.
