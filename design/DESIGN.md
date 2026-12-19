# ClearPath Adboard — Design

The design system for Adboard, exported from the design system artifact. Tokens are in `tokens.css`; one mockup per screen is in `screens/` (open in a browser; each has a dark state switcher at the bottom for its empty, loading and error states).

Adboard is the tool ClearPath Financial's compliance team uses to review marketing before it ships. Reviewers spend all day in it; marketers and affiliate partners visit a few times a week to submit and fix. **None of them are technical.** They are compliance analysts, marketers and partner staff, so the product should read like a well-made office tool, never like a code editor. Everything here serves one number: **assets reviewed correctly, per reviewer, per day**. The look is calm and dense, with graphite on neutral grays and color reserved for meaning. It runs in light mode only, on desktop.

## Principles

- **Throughput first.** Content and flags sit side by side and the decision buttons stay in the header, so a reviewer never scrolls to act. Remove a click before adding a feature.
- **One next step, always filled.** Every reviewer screen has exactly one filled button, and it's the next step: **Start next review** in the queue, **Confirm** on the selected flag, then **Request changes** or **Approve & next**. Each step moves on by itself (to the next flag, then the next submission), so a reviewer never stops to choose what to do. Undo replaces "Are you sure?".
- **Calm and dense.** Quiet chrome, 13px UI text, 40px rows, hairline borders, no decorative color. Color appears only for **severity, status and selection**.
- **Plain words, familiar pictures.** Labels use everyday language ("Compare versions", "Check for issues", "Version 2") and icons show everyday objects. No code fonts, version shorthand ("v2") or developer symbols.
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
| Showing changes | Diff, Compare v1→v2 |
| Check for issues | Run check, Scan |
| Send for review | Submit v3 |
| To review · Fixed · No longer applies | Open · Resolved · Outdated |
| Found by AI review · Added by Dana Reyes | Source: ai · manual |
| High risk · 7 | Risk 7/10 |
| The AI review didn't finish. Try again | AI check failed (attempt 3/3). Retry |
| Started reviewing | Claimed |
- **Numbers:** `$40,000`, `$199/mo`, `4.2 h`, `86%`. Relative ages in rows ("2d", "5h"), absolute timestamps on hover and in the audit log.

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
| Low severity · In review · Checking | `info-*` | `info` · `contrast` (half-filled circle) · progress bar |
| Approved · Fixed · Checked | `success-*` | `circle-check` · `check` · `check` |
| Draft · Withdrawn · Dismissed · No longer applies · To review | `muted-foreground` on `muted` | `circle-dashed` · `circle-slash` · `circle-slash` · `history` · `circle` |

- **Risk score (1–10)** is a small tinted chip with the number: 1–3 neutral, 4–6 `warning-*`, 7–10 `danger-*`. On the submission page it also says the band in words ("High risk · 7").
- **Highlights on content:** flagged text gets `highlight-<severity>` behind it, a 2px `<severity>-solid` underline, and a numbered superscript marker that matches the flag card. When its flag is selected or hovered it switches to `highlight-<severity>-active` and gains a 2px `ring` outline. Closed flags fade to `highlight-muted` with a dotted underline, and only when "Show closed" is on.
- **Numbered boxes on PDF and image:** a 2px `<severity>-solid` rectangle with `radius-sm` corners and a numbered tag (white `number` style on the solid color) hanging from its top-left. A selected box gets a 3px stroke and a `primary` tag.
- **Compare (diff):** removed text uses `diff-del-bg` and `diff-del-fg` and is struck through. Inserted text uses `diff-ins-bg` and `diff-ins-fg` and is underlined. The strike and underline carry the meaning; the color confirms it.

### Type

- **Geist** for everything, including numbers, citations and versions. There is no code font: monospace reads as "for developers". Geist is on Google Fonts; in Next.js load it with `next/font/google`. Use tabular numerals (`font-variant-numeric: tabular-nums`) wherever numbers line up: tables, counts, stats, risk.
- Default UI text is `ui` (13/18). Buttons and row titles are `ui-strong`. Flag explanations and threads are `body` (14/20). The submitted asset itself is `content` (15/24) so copy reads like copy. Page titles are `title-lg`, modal and card titles `title`, meta `caption`, sidebar section headings `label`, dashboard and scorecard numbers `stat`.

### Spacing, radius, elevation

- Use a 4px grid with the steps `space-1` … `space-12`. Rows are `row-height` (40px) with `space-3` side padding. Flag cards pad `space-4`. Modals pad `space-5`. Page gutters are `space-8`.
- Radii stay small and consistent: `radius-sm` for badges and marks, `radius-md` for controls, `radius-lg` for cards and popovers, `radius-xl` for modals.
- **Borders, not shadows, for structure.** Shadows are only for things that float: `shadow-popover` for menus and toasts, `shadow-modal` for modals and search, `shadow-sm` for the selected flag card and drag overlays, and `shadow-xs` for inputs.

### Layout

- **App shell:** a `sidebar-width` sidebar. From top to bottom it holds the workspace switcher, search, To review (compliance only), the workspace and folder tree, Reports (Dashboard, Partner scorecards), then notifications, settings and account. The main area fills the rest of the screen.
- **Submission page:** a `header-height` header carries only what identifies the item and decides it: breadcrumbs, title, status, risk, and the decision buttons on the right. Breadcrumbs show only the nearest folder ("… › Spring campaigns › Spring personal loan email"); higher levels sit behind the "…" menu, so deep folders never crowd the header. Tools about the content (the version menu, Showing changes, who sent it, check status) sit in a quiet toolbar right above the content. From version 2 on, the page opens with changes shown, so the reviewer reads only what changed. The content pane flexes, capped at `content-measure` for text, and the flags panel on the right is `flags-panel-width`. Both scroll independently, and the header never scrolls.
- Design for 1280–1920px wide. Below 1280 the flags panel narrows to 360px; phones are not supported.

### Reports and charts

- **Pick the simplest form.** A single number is a stat tile, not a chart. Rankings are horizontal bars, largest first. Change over time is columns. Never pies, never two axes.
- **One color per chart.** Bars and columns are `chart`; hover is `chart-hover`; a bar that is different in kind (Unassigned) is `chart-muted`. Status colors never appear as series colors, so red always means a problem.
- **Label sparingly.** Bar values sit at the tip in `muted-foreground`; column charts label only the latest value. Everything else is in a hover/focus tooltip. A goal or average is one dashed `muted-foreground` line with its label on the left.
- **Every chart can be a table** (the Table button), every bar is keyboard-focusable with a full accessible label, and every chart has loading (skeleton) and empty (dashed box, one plain sentence) states.
- **Filters go in one row above everything,** date range first. Stat tiles always say what they compare to ("than last month", "All partners: 63%").

### Motion

- Use `duration-instant` for hover, `duration-fast` with `ease-out` for popovers and selection, and `duration-base` for modals and optimistic row changes. `duration-slow` is reserved for the skeleton shimmer and the check-running bar.
- Moves are opacity plus 4–8px of translation or scale 0.98→1. Nothing bounces.
- Under `prefers-reduced-motion: reduce`, drop the translation and scale, keep the opacity, and stop the shimmer and progress loops.

### States

- **Focus:** a 2px solid `ring` with a 2px `card`-colored offset on every interactive element, keyboard only (`:focus-visible`).
- **Loading:** skeleton blocks in `muted` with a `duration-slow` shimmer, shaped like the content they replace. Never spinners, except a tiny inline one inside a busy button.
- **Error:** an inline banner in `danger-bg` with `danger-fg` text, an icon, the cause in plain words and a "Try again" button. Toasts (Sonner) are only for confirmations and undo.
- **Disabled:** 50% opacity plus a reason. A blocked Approve stays visible and shows the blocker in a `warning` tooltip and inline note.
- **Empty:** a centered icon, one line of `title`, one line of `muted-foreground`, and an optional action.

## Iconography

- **Lucide**, outline, at `icon-sm` (14px) in rows and badges and `icon-md` (16px) in buttons and the sidebar, with stroke width 1.75. Icons inherit `currentColor`.
- **Everyday objects only.** Envelopes, shields, folders, two columns side by side. Never developer symbols: no branches or pull-request arrows, terminals, brackets or command keys.
- **Content types:** Text `type`, Web page `globe`, Email `mail`, PDF `file-text`, Image `image`.
- **Flag sources:** Rule check `scale`, AI review `sparkles`, Added by a person `user`.
- **Severity:** High `octagon-alert` (a stop sign), Medium `triangle-alert`, Low `info`, always followed by the word.
- **Actions:** Approve `check`, Request changes `undo-2`, Reject `ban`, Compare versions `columns-2`, Check for issues `shield-check`, Send for review `send`, Comment `message-square`, Use suggested wording `pen-line`.
- **Keyboard shortcuts** exist (search, next and previous flag, close, confirm) but appear on screen only in the sidebar's Search field. Everywhere else they live in tooltips.
- No emoji, ever.
- Component previews here inline a small set of Lucide-shaped glyphs so the bundle stays self-contained. In the app, import them from `lucide-react`.

## Logo

- The product mark is a graphite (`primary`) rounded square holding a white path that turns into a check: a clear path to approval. Pair it with the wordmark "Adboard" set in Geist 600 at `ui-strong` size in the sidebar. It is drawn for this fictional brand; see `assets/Logos`.

## Tokens

All values are in `tokens.css` as CSS custom properties (oklch), using shadcn/ui's names for the base theme. The hex values below are the originals the contrast checks were run on. Every text pairing passes WCAG AA (4.5:1); `input` borders and chart marks pass 3:1.

### Color

| Token | Hex | oklch | Use |
|---|---|---|---|
| `background` | #f7f7f8 | oklch(97.6% 0 0) | App canvas behind panels: the strip around the content pane and flags panel, page background of queue, dashboard and settings. |
| `foreground` | #18181b | oklch(21.0% 0.006 285.9) | Primary text and icons on background, card, popover, muted, sidebar, selected and every highlight tint (≥11:1 on all of them). |
| `card` | #ffffff | oklch(100.0% 0 0) | Raised surfaces: content pane, flag cards, queue table, modals' body, inputs. |
| `card-foreground` | `{foreground}` |  | Text on card. Same as foreground; kept for shadcn/ui parity. |
| `popover` | #ffffff | oklch(100.0% 0 0) | Menus, version dropdown, notifications popover, ⌘K palette. |
| `popover-foreground` | `{foreground}` |  | Text on popover. |
| `primary` | #26262b | oklch(27.1% 0.009 285.8) | Graphite accent. The one filled button per view (Approve, Submit, Save), current nav item marker, selected flag outline, switch-on track. White text on it is 14:1. |
| `primary-hover` | #3a3a41 | oklch(35.1% 0.012 285.8) | Hover and pressed fill for primary buttons. |
| `primary-foreground` | #fafafa | oklch(98.5% 0 0) | Text and icons on primary and primary-hover. |
| `secondary` | #efeff1 | oklch(95.3% 0.003 286.3) | Fill of secondary buttons (Request changes, Compare, Cancel) and segmented-control track. |
| `secondary-foreground` | `{foreground}` |  | Text on secondary. |
| `muted` | #f1f1f3 | oklch(95.9% 0.003 286.3) | Quiet wells: thread composer, citation chips, skeleton base, table header row. |
| `muted-foreground` | #5f5f69 | oklch(48.9% 0.016 285.8) | Secondary text: metadata, timestamps, column headers, placeholder, helper text. Reads ≥5.1:1 on card, background, muted, secondary, sidebar and sidebar-accent. |
| `subtle-foreground` | #85858f | oklch(62.0% 0.015 286.0) | Non-text marks only: inactive icons, tree chevrons, dividers in breadcrumbs. 3.3:1 on sidebar, 3.6:1 on card — never body text. |
| `accent` | #f0f0f2 | oklch(95.6% 0.003 286.3) | Hover fill for rows, menu items, ghost buttons. |
| `accent-foreground` | `{foreground}` |  | Text on accent. |
| `selected` | #e6e6eb | oklch(92.6% 0.007 286.3) | Selected row in queue / workspace lists, active menu item under keyboard focus, active saved view. |
| `border` | #e4e4e8 | oklch(92.0% 0.005 286.3) | Hairlines between panels, rows, card edges. Decorative separation only. |
| `input` | #8a8a94 | oklch(63.7% 0.015 286.0) | Borders of text inputs, selects and checkboxes — 3.4:1 on card, 3.2:1 on background, so controls are findable without color. |
| `ring` | #26262b | oklch(27.1% 0.009 285.8) | Keyboard focus: 2px solid ring with a 2px card-colored gap (≥13:1 on every surface). |
| `scrim` | `rgba(24, 24, 27, 0.32)` |  | Backdrop behind modals and the ⌘K palette. |
| `sidebar` | #f3f3f5 | oklch(96.5% 0.003 286.3) | App shell sidebar background. |
| `sidebar-foreground` | `{foreground}` |  | Nav item labels on sidebar and sidebar-accent. |
| `sidebar-accent` | #e7e7ea | oklch(92.9% 0.004 286.3) | Hover and current item fill in the sidebar. |
| `sidebar-border` | #e4e4e8 | oklch(92.0% 0.005 286.3) | Sidebar right edge and section dividers. |
| `danger-fg` | #b1261b | oklch(49.7% 0.177 29.5) | Text and icons for High severity, Rejected, Confirmed, Check failed. 5.9:1 on danger-bg, 6.6:1 on card. |
| `danger-bg` | #fdeeec | oklch(96.0% 0.017 26.6) | Tint behind danger badges and the AI-failed / error banners. |
| `danger-border` | #f2bcb6 | oklch(84.2% 0.063 25.8) | Border of danger badges and banners (decorative; meaning is carried by icon + word). |
| `danger-solid` | #c9302c | oklch(55.1% 0.190 27.2) | High-severity marks: highlight underline, numbered box on PDF/image, destructive button fill (white text 5.3:1). |
| `warning-fg` | #8a4b06 | oklch(47.9% 0.111 58.9) | Text and icons for Medium severity and Changes requested. 6.2:1 on warning-bg. |
| `warning-bg` | #fdf3e3 | oklch(96.8% 0.024 79.7) | Tint behind warning badges and the approve-blocked notice. |
| `warning-border` | #edcf9e | oklch(86.8% 0.072 79.7) | Border of warning badges and banners. |
| `warning-solid` | #a35d09 | oklch(54.7% 0.124 61.4) | Medium-severity marks: highlight underline, numbered box. White numerals on it 5.1:1. |
| `info-fg` | #2453a6 | oklch(45.8% 0.144 260.8) | Text and icons for Low severity, In review, check running. 6.5:1 on info-bg. |
| `info-bg` | #edf2fc | oklch(96.0% 0.014 264.5) | Tint behind info badges and the check-running banner. |
| `info-border` | #bccbee | oklch(84.2% 0.052 267.0) | Border of info badges and banners. |
| `info-solid` | #3a66c4 | oklch(53.0% 0.155 263.2) | Low-severity marks: highlight underline, numbered box, the check-running progress bar. |
| `success-fg` | #1b6b3f | oklch(46.9% 0.104 154.5) | Text and icons for Approved, Resolved, Check done. 5.8:1 on success-bg. |
| `success-bg` | #e9f5ee | oklch(95.9% 0.016 160.6) | Tint behind success badges and toasts. |
| `success-border` | #b4dcc4 | oklch(85.9% 0.053 158.7) | Border of success badges. |
| `success-solid` | #23784a | oklch(51.0% 0.109 155.3) | Approve-confirmed toast icon, approval-rate bars. White text on it 5.4:1. |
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
| `stat` | 28px / 32px | 600 | Dashboard and scorecard KPI numbers. Tabular numerals. |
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

How each component looks and behaves. Names match the reference renderings in the design system; in the app they are shadcn/ui (Base UI) components styled with the tokens above.

### Actions

#### Button

Every action in Adboard: the decision buttons, flag actions, modal confirms and toolbar icons.

**Props:** `variant` = `primary` | `secondary` | `outline` | `ghost` | `danger-ghost` | `destructive` (default `secondary`); `size` = `md` (32px) | `sm` (28px); `icon` and `iconRight` take Lucide names; `loading`; `disabled`; plus the usual button props. Children are the label; leave them out for an icon-only button and pass `aria-label`.

- **One `primary` per view**, for the thing the screen is for: Approve, Send for review, Create draft, Save.
- `secondary` is for the other real choices (Request changes, Confirm, Check for issues). Use `outline` on busy surfaces (toolbars, banners), `ghost` for low-weight actions inside cards (Dismiss, Comment, Reopen).
- **Reject** in the header is `danger-ghost`. The red fill `destructive` appears only as the confirm button inside the reject modal.
- Labels are a verb in sentence case that names the outcome in everyday words: "Send for review", not "Submit v3"; "Compare versions", not "Diff". No keyboard hints on buttons.
- **Disabled buttons always come with a visible reason** nearby. A blocked Approve uses `DecisionButtons`, never a bare disabled button.
- `loading` swaps the icon for a small spinner and keeps the label. This is the only place a spinner is allowed.

#### DecisionButtons

The three review decisions (Reject, Request changes, Approve), always top right in the submission header, with the reason when one is unavailable.

**Props:** `openFlags` (flags still To review), `confirmedFlags` (confirmed issues not yet fixed), `checkRunning` (boolean), `next` (there's another item in the queue: Approve reads "Approve & next"), `onApprove`, `onRequestChanges`, `onReject`.

- **The filled button is always the next step.** While flags wait for review, no decision is filled: the next step is the selected flag's Confirm. Once every flag is reviewed and some are confirmed, **Request changes** fills. Once every flag is closed, **Approve & next** fills.
- **Approve is blocked** while any flag is To review or Confirmed, or while a check is running. The `lock` chip says what's left in plain words ("2 flags to review, 1 issue to fix", "Waiting for the check to finish").
- **Request changes** needs every flag reviewed and at least one confirmed. Its modal lists the confirmed flags that will go back (each already carries its explanation and suggested wording), takes an optional note, and ends with "Send and open next".
- Every decision opens the next item in the reviewer's queue and shows a toast with Undo. Reject opens a modal first.
- Never hide a decision. A disabled button that explains itself teaches the rules.

#### Kbd

A keyboard hint chip. Most Adboard users aren't keyboard people, so hints stay out of the way.

**Props:** `keys`, an array of key labels (`['⌘','K']`). Use the glyphs ⌘ ↵ ↑ ↓ and the word `esc`.

- The shortcuts are **⌘K** (search), **J / K** (next and previous flag on the submission page), **Esc** (close or clear) and **⌘↵** (confirm a dialog). Don't invent more.
- Show a hint on screen in one place only: the Search field in the sidebar. Everywhere else the shortcut appears in the control's `Tooltip`, so screens never read like a code editor.

### Forms

#### Field

A label, a control, then a hint or an error. Wraps `Input`, `Textarea` and `Select`.

**Props:** `label`, `hint`, `error` (replaces the hint and adds an icon), `optional`; children are the control. `Input` adds `icon` and `invalid`. `Select` takes `value`, `placeholder` and `icon` (it is the closed trigger; the open list is a `Menu`).

- Controls are 32px tall with `radius-md`, a `card` fill and an `input` border (3.4:1, findable without color). Focus is the 2px `ring`.
- Labels sit above controls, in sentence case, with no colons. Hints explain consequences ("Visible to the submitter").
- Errors appear on blur or submit, never while typing. Say how to fix it.
- Body-length input (comments, reasons) uses `Textarea` at 14/20.

#### ChoiceGroup

A row of selectable cards for a small, important choice. Its main use is the content type picker in the New submission modal.

**Props:** `options` (`[{ value, label, icon, sub }]`), `value`, `onChange`, `label` (accessible name).

- Use it for 2–5 options that deserve an icon and a one-line explanation. Use `Select` for longer lists (product, channel, folder).
- The selected card gets a 2px `primary` outline (border plus inset), not a color fill. Arrow keys move between cards (radiogroup).

#### Switch

An on/off setting that takes effect right away. Not used on any screen yet (notification preferences are deferred); keep it in the component set.

**Props:** `checked`, `onChange`, `disabled`, `label` (the accessible name, required since the switch has no visible text of its own).

- Off is `input` gray, on is `primary`. The knob slides 14px.
- Use a switch only when the change saves immediately. Inside a form that has a Save button, use a checkbox.

### Status and severity

#### StatusBadge

The submission's lifecycle status: Draft, In review, Changes requested, Approved, Rejected or Withdrawn.

**Props:** `status` = `draft` | `in_review` | `changes_requested` | `approved` | `rejected` | `withdrawn`; `plain` (boolean).

- The **pill** (tinted) goes in the submission header and on workspace cards. Use `plain` (icon + word, no fill) in table rows to keep the queue calm.
- The icon and word always appear together, never color alone: `circle-dashed` Draft, half-filled circle In review, `undo-2` Changes requested, `circle-check` Approved, `ban` Rejected, `circle-slash` Withdrawn.
- The colors follow the semantic families: In review is `info-*`, Changes requested `warning-*`, Approved `success-*` and Rejected `danger-*`. Draft and Withdrawn are neutral.

#### SeverityBadge

How serious a flag is: High, Medium or Low, always as a familiar warning icon plus the word.

**Props:** `severity` = `high` | `medium` | `low`; `plain` (boolean).

- Icons everyone already knows: `octagon-alert` (stop sign) for High, `triangle-alert` for Medium, `info` for Low. Shape and word carry the meaning without color.
- Use `plain` (colored icon and word, no fill) inside flag cards and the tinted pill in filters and summaries. Queue rows show a plain total instead (`FlagCounts`).
- Order is always High, Medium, Low.

#### FlagStatusBadge

Where a single flag stands, in words a marketer understands: To review, Confirmed, Fixed, Dismissed or No longer applies.

**Props:** `status` = `open` | `confirmed` | `resolved` | `dismissed` | `outdated` (the data names stay; only the labels are friendly).

- **To review** is a white chip with an `input` border, meaning a reviewer still has to decide.
- **Confirmed** is `danger-*`: a real issue the submitter must fix. Confirmed still blocks Approve.
- **Fixed** is `success-*`. **Dismissed** is neutral and always carries a reason. **No longer applies** is neutral with a `history` icon, set automatically when the flagged words are gone in a newer version.
- Only compliance staff change a flag's status. Submitters see the badge read-only.

#### SourceTag

Where a flag came from: a rule check, the AI review, or a person who added it.

**Props:** `source` = `rule` | `ai` | `manual`; `by` (optional name, for manual flags).

- Quiet by design: `muted-foreground`, 12px, icon plus words (`scale` "Rule check", `sparkles` "AI review", `user` "Added by Dana Reyes").
- Flag cards show it only for AI and person-added flags. Rule checks are the default, so they go unlabeled.
- Never color the source. Reviewers weigh flags by severity, not by origin.

#### RiskScore

The submission's 1–10 risk score, computed from its open flags. It orders the queue.

**Props:** `score` (1–10); `label` (adds the band in words: "High risk | 7").

- A small tinted chip with the number. Bands: **1–3** Low risk (neutral), **4–6** Medium risk (`warning-*`), **7–10** High risk (`danger-*`).
- The submission header uses `label`, so the number never appears without its meaning. Queue rows use the bare chip, with "High risk (7 out of 10)" in its tooltip.

#### CheckStatus

The state of the automatic check for issues (rule checks first, then the AI review): waiting, checking, checked, or the AI review didn't finish.

**Props:** `state` = `pending` | `running` | `done` | `failed`; `title` and `detail` override the default copy; `onRetry` (failed).

- **Checking** is an `info` banner ("Checking for issues…") with a looping 2px progress bar (stopped under reduced motion) and one sentence on what's happening. People can keep reading; flags appear as they're found.
- **Didn't finish** is a `danger` banner that says what still works: rule check flags are ready, so review can go on. It offers "Try again". The AI retries on its own up to 3 times before this appears.
- **Waiting** and **Checked** are one quiet line in the toolbar above the content ("Checked 2 minutes ago").
- While running, Approve is blocked (see `DecisionButtons`).

### Review

#### NextUp

The review queue's one call to action: the next submission to review, why it's next, and a button to start it.

**Props:** `item` (`{ risk, title, workspace, version, overdue, ageLong, why }`, or null when the queue is empty), `onStart`, `unassigned` (count, offered when empty), `doneTitle`, `doneText`.

- Sits at the top of the queue, above the filters. It holds the page's only filled button, **Start next review**, which opens the item and assigns it to you.
- Under the title: why it's next ("Overdue, waiting 3 days" in red with a clock, then a plain reason such as "1 flag left from version 2"). For a resubmission it says the changes will be highlighted.
- Empty: a green check, "You're all caught up", and **Take the next unassigned (7)**, so a reviewer never has to go looking for work.
- The next item is the top of the queue's order: overdue first, then riskiest, then oldest.

#### FlagCard

One compliance issue in the flags panel: what's wrong in plain words, why it matters, better wording, and the conversation about it.

**Props:** `flag` (`{ title, severity, regulation, citation, source, status, explanation, fix, reason, by, thread: [{ author, org, time, text }] }`), `number` (matches the highlight marker), `selected`, `expanded` (defaults to `selected`), `mode` = `review` | `draft`, and the handlers `onSelect`, `onConfirm`, `onDismiss`, `onReopen`, `onApplyFix`, `onToggleThread`, `onHover`.

- **Reopen** puts a dismissed or confirmed flag back to To review (and clears the dismiss reason). A flag that no longer applies can't be reopened; the system sets that state.
- **Collapsed** (every card that isn't selected): number tag · title · one meta line (severity icon and word · regulation · source, only for AI or person-added flags) · status · the explanation cut to two lines · actions. That's enough to scan and decide.
- **Expanded** (the selected card): the full explanation, the suggested wording, and the conversation with a reply box. Only one card is expanded at a time, so the panel never turns into a wall of text.
- Titles say what's wrong in everyday words ("Payment shown without APR", "Lender not named"), not rule IDs. The citation is there for reviewers but never the headline.
- **Review mode** (compliance): To review shows Confirm and Dismiss. On the selected card Confirm is the filled button, since it's the next step. Confirming, or dismissing through the reason dialog, selects the next flag to review on its own; C and D are the shortcuts, shown in tooltips.
- A flag that wasn't in the previous version gets a blue "New" in its meta line, so re-reviews can focus on what's new. **Draft mode** (submitters): "Use suggested wording" drops the fix into the editor; status is read-only.
- Closed flags (Fixed, Dismissed, No longer applies) collapse to a single line on `background`, hidden behind "Show closed".
- Threads are public to the submitter, including affiliates; there are no private notes. Say so in the composer placeholder when an affiliate is on the submission.
- Never use a colored left border to mark severity. The number tag and severity icon do that.

#### Highlight

Flagged text inside the submitted content (rich text, email, URL extract): a tint, an underline and a numbered marker that links to its flag card.

**Props:** `severity` = `high` | `medium` | `low`; `number`; `active`; `closed`; `label` (accessible name); `onClick`, `onHover`, `onLeave`. Children are the flagged text.

- Rest: `highlight-<severity>` behind the text, a 2px `<severity>-solid` underline, and a superscript number tag in the severity solid.
- **Active** (its flag is selected or hovered): `highlight-<severity>-active` plus a 2px `ring` outline, and the number tag turns `primary`. Selection syncs both ways within `duration-fast`.
- **Closed** flags show only when "Show closed" is on: `highlight-muted` with a dotted underline.
- Overlapping flags nest: the higher severity draws the underline and both numbers show.
- In review mode, selecting any text offers "Add flag" in a small popover anchored to the selection.

#### AnnotationBox

A numbered rectangle drawn over a PDF page or image, marking where a flag applies when there is no selectable text.

**Props:** `severity`, `number`, `x`, `y`, `w`, `h` (in page pixels at the current zoom), `active`, `onClick`.

- A 2px `<severity>-solid` stroke with `radius-sm` corners and a faint 6% fill of the same hue. The number tag hangs from the top-left corner, outside the box, so it never covers content.
- **Active:** a 3px stroke, a white halo and a `primary` number tag.
- Pages render with pdf.js on `muted`, centered, with `shadow-sm`. Boxes scale with zoom. Reviewers add a box by dragging on the page in review mode.

#### Diff

An inline red and green diff for Compare: what changed between two versions of a submission.

**Props:** `parts`, a list of `[op, text]` where op is `'='` (same), `'-'` (removed) or `'+'` (added).

- Removed text uses `diff-del-bg` and `diff-del-fg` and is **struck through**. Added text uses `diff-ins-bg` and `diff-ins-fg` and is **underlined**, so the meaning never depends on color. Screen readers hear "removed:" and "added:".
- Compare is word-level and inline in the content pane (not side by side) for text, email and URL types. PDF and image use a side-by-side view with a swipe slider.
- On the review page, changes show by default from version 2 on; the toolbar's "Showing changes" button turns them off. No banner: the marks speak for themselves. Flags whose wording is gone are marked "No longer applies", and decisions stay available.

### Lists and data

#### QueueTable

The review queue: one 40px row per submission. Overdue work comes first, then the riskiest, then the oldest. Reviewers live here.

**Props:** `rows` (`[{ id, risk, title, workspace, version, type, product, status, flags: { high, medium, low }, assignee, age, ageLong, overdue, selected, onClick }]`), `loading` (skeleton rows), `empty` (a custom `EmptyState`).

- **Columns:** Risk · Submission (title, then workspace and "version 2") · Product · Status · Flags ("3 flags", with a red stop-sign icon when any is high; the split by severity is in the tooltip) · Assignee · Waiting.
- **Overdue** rows (waiting past the 2-day goal) show a red clock and the age, with "overdue" for screen readers, and sort to the top.
- The usual way in is the `NextUp` card's "Start next review" above the table; rows stay clickable for anyone who wants to choose. After a decision, the next row opens. Arrow keys and J/K also move the selection but aren't advertised on screen.
- Hovering an unassigned row reveals "Claim" in place of the avatar. Managers get a row checkbox for bulk Assign.
- Use `card` rows inside a `radius-lg` bordered table on `background`. The header row is 32px on `background`, sticky. Ages use tabular numerals.
- Loading shows five skeleton rows. When the queue is empty, the `NextUp` card says "You're all caught up" and offers the next unassigned item.

#### ActivityFeed

The per-submission history (the Activity tab), drawn from the append-only audit log.

**Props:** `items` (`[{ icon, who, text, time }]`).

- Oldest at the top, with a hairline timeline. Names are weight 500 and times are `muted-foreground` (absolute on hover).
- Every change appears, written as a sentence: sent, check results, started reviewing or assigned, flag confirmed, dismissed (with the reason), fixed or no longer applies, replies, decisions. Nothing is editable or deletable.

#### Avatar

A person's initials: assignee in queue rows, thread authors, the account menu.

**Props:** `name` (leave it out for Unassigned, which shows a dashed outline); `size` = `sm` (20px, default) | `md` (24px).

- Neutral only (`selected` fill), never a rainbow of colors: color is reserved for meaning.
- In queue rows, clicking the Unassigned avatar claims the item.

#### StatTile

One headline number with its label and how it changed. Used in a row of four at the top of the dashboard and in threes on a partner scorecard.

**Props:** `label`, `value` (already formatted, such as "4.2 h" or "62%"), `delta` (`{ up, good, text }`), `note`.

- The label says what the number is in plain words ("Approved on the first try", not "FTAR").
- The change always names what it compares to ("than last month"). `good` colors it `success-fg` or `danger-fg`; the arrow and the words carry the meaning, so color is never the only signal. Leave `good` out when up or down isn't better or worse.
- Use `note` instead of a change when there's nothing fair to compare against, such as the partner average.
- Values use the regular figures at 28px. Show "—" when there's no data, never 0% for "nothing yet".

#### BarChart

Horizontal bars for ranking things: the most common issues, who has the most work. Sorted largest first.

**Props:** `title`, `description`, `rows` (`[{ label, value, note, muted }]`), `format`, `labelWidth`, `labelHead` and `valueHead` (the table view's column names), `loading`, `empty`.

- One series in one color, `chart`. A `muted` row (such as "Unassigned") uses `chart-muted` so it reads as different in kind. No legend.
- Bars are 16px with a 4px rounded end and a square start. The value sits at each bar's tip in `muted-foreground`.
- Hover or focus a bar to see its `note` in a tooltip; each bar is focusable and has a full accessible label.
- Every chart has a Table button that swaps in the same numbers as a table. Loading shows a skeleton the size of the chart; no data shows a dashed empty box with a plain sentence.

#### ColumnChart

Columns over time: submissions reviewed each week, a partner's approval rate by month.

**Props:** `title`, `description`, `rows` (`[{ label, value, note }]`, oldest first), `reference` (`{ value, label }`, a dashed line such as a goal or an average), `format`, `height`, `labelHead`, `valueHead`, `loading`, `empty`.

- One series in `chart`, up to 24px wide with a rounded top. Three hairline gridlines and a round-number top.
- Only the latest value is labeled; hover or focus any column for its value.
- A reference line is dashed `muted-foreground` with its label on the left. Use one at most.
- Never put a second measure on another axis. Two measures means two charts.
- Same Table button, loading and empty states as BarChart.

### Navigation and app shell

#### Sidebar

The app shell's left rail: workspace switcher, search, saved views, the folder tree, insights links, notifications and account.

**Props:** `role` = `compliance` | `submitter` (submitters get no To review or Reports sections); `current` (which item is active: `my`, `unassigned`, `high`, `affiliates`, `dashboard`, `scorecards`, `settings`, or a tree key); `views` and `tree` (arrays of `{ text, icon, count, current, tree: 'open' | 'closed' | 'leaf', depth }`); `workspace`, `user`, `userRole`, `unread`.

- `sidebar-width`, `sidebar` background, 28px items, `sidebar-accent` for hover and current (current is also weight 500 with a `foreground` icon).
- **Order:** switcher → Search → To review (compliance only: My queue, Unassigned, High risk, From partners, with counts) → Workspaces tree (drag and drop with dnd-kit, rename inline) → Reports (Dashboard, Partner scorecards; managers and affiliate managers) → bottom: Notifications (unread count), Settings (compliance manager and affiliate manager only), account.
- Affiliate users see only their workspace: the switcher shows their partner name, and the tree is their folders.
- Section labels use the `label` style. Counts are `muted-foreground` with tabular numerals.

#### Breadcrumbs

The path to the current page, left of the title in the page header. It shows only the nearest folder, so long paths never crowd the header.

**Props:** `items` (the path above the current item, workspace first and nearest folder last; leave the current item out, the page title shows it); `max` (how many of the nearest levels to show, default 1); `open` (start with the menu open, for previews).

- One level above: show it as is ("LoanCompareSite › Spring campaigns"). Two or more: show "… › nearest folder › title". The "…" button opens a menu of the hidden levels, top first, and its tooltip spells out the full path.
- `muted-foreground` links with `chevron-right` separators in `subtle-foreground`. A very long folder name truncates with an ellipsis at 200px.
- The page title is never part of the breadcrumb. It sits after the last chevron in the `title` style.

#### Tabs

Underline tabs that switch a panel's view, such as Flags | Activity on the submission page and People | Workspaces in Settings.

**Props:** `tabs` (`[{ id, label, count }]`), `value`, `onChange`.

- The active tab is `foreground` with a 2px `primary` underline; inactive tabs are `muted-foreground`. Counts appear in a small gray chip.
- Use two to four tabs. Never nest them. Don't use tabs to switch between main pages: that's the sidebar's job.

#### Menu

A popover list of actions or options. It powers the version dropdown, row overflow menus, the workspace switcher and the open state of `Select`.

**Props:** `items`, where each is `{ text, sub, icon, right, checked, active }`, or `{ label }` for a group heading, or `{ sep: true }` for a divider.

- 30px items, `radius-md`, hover and keyboard-active rows use `selected`. The panel is `popover` with `radius-lg` and `shadow-popover`, entering at `duration-fast`.
- **Version menu** ("Version 2 of 2"): newest first, each with who sent it and what happened, then "Compare with version 1". Always write "Version 2", never "v2".
- Destructive items (Withdraw, Delete folder) go last, in `danger-fg`, after a separator.

#### CommandPalette

Search, opened from the sidebar's Search field (or ⌘K): find any submission, workspace or folder, or start a common action.

**Props:** `query`, `groups` (`[{ label, items: [{ icon, text, right, active }] }]`). In the app this wraps shadcn's Command (cmdk) inside a Base UI Dialog.

- 600px wide, `radius-xl`, `shadow-modal` over `scrim`, 15px input. Results are grouped Submissions, Workspaces, Folders, Actions, and matched characters go bold.
- Empty query shows recent submissions and common actions (New submission, My queue).
- Results respect access: affiliates only see their own workspace.

#### Icon

Lucide-shaped outline icons at stroke 1.75. In the app, import the same names from `lucide-react`.

**Props:** `name` (a Lucide name, as listed in the README's Iconography section), `size` (14 in rows and badges, 16 in buttons and nav), `strokeWidth`, `label` (gives it role="img" and an accessible name; otherwise it is hidden from assistive tech).

- Pick icons for everyday objects and actions (an envelope, a shield, two columns), never developer symbols like branches, terminals or brackets.
- Icons inherit `currentColor`: `muted-foreground` when idle, `foreground` when active, the semantic `*-fg` inside badges.
- The set here is a self-contained subset for the previews. Hover a tile to see its name.

#### Logo

The Adboard mark: a graphite rounded square holding a path that turns into a check. Use it with the "Adboard" wordmark in the sidebar and on the sign-in page.

**Props:** `size` (px, default 24); `wordmark` (adds "Adboard" in Geist 600); `textSize`.

- The mark draws in `primary` and `primary-foreground`, so it follows the tokens. A standalone SVG is in `assets/Logos`.
- Minimum size is 16px. Clear space equals a quarter of its size. Don't recolor it, outline it or put it on a busy background.
- The wordmark is plain type. Don't redraw it as outlines.

### Overlays

#### Modal

A centered dialog for anything that needs input before it happens: dismiss reason, request changes, reject, invite, new submission. Adboard prefers modals to side sheets.

**Props:** `title`, `description`, children (body), `confirmLabel`, `destructive`, `confirmDisabled`, `onConfirm`, `onClose`, `footerLeft`, `size` = `md` (480px) | `lg` (640px), `inline` (no scrim), `footer: false`.

- **Esc** closes; **⌘↵** confirms (mentioned only in the confirm button's tooltip). Focus lands on the first field. On a destructive modal, focus lands on Cancel instead.
- Title is a question or a verb phrase ("Dismiss flag 3?", "Request changes"). The confirm label repeats the verb ("Dismiss flag", "Send to LoanCompareSite"), never "OK".
- `radius-xl`, `shadow-modal`, `scrim` backdrop. It enters with `duration-base` and `ease-out` (fade plus 6px rise, opacity only under reduced motion).
- The footer sits on `background` with a top hairline: Cancel (ghost), then confirm (primary, or destructive for Reject).
- **Request changes** lists the confirmed flags (read-only) and an optional summary note. **Reject** requires a reason.

#### Tooltip

A small graphite label shown on hover or focus after 400ms. It explains, never instructs.

**Props:** children (text); `icon`; `kbd` (shortcut hint).

- Use it for icon-only buttons, truncated titles, what a regulation citation means, the reason behind a disabled control, and keyboard shortcuts (`kbd`), which never appear on screen otherwise.
- Never put essential information only in a tooltip. A blocked Approve also shows its reason inline.
- `primary` fill, `primary-foreground` text at 12/16, `radius-md`, `shadow-popover`.

#### NotificationsPopover

The bell in the sidebar footer opens this: replies, assignments, decisions on your submissions.

**Props:** `items` (`[{ text, time, read }]`); text may contain bold names.

- Unread items show a 6px `primary` dot. "Mark all read" sits top right. Clicking an item opens the submission with the relevant flag selected.
- Keep it short: the 20 most recent. There's no "View all" page.

#### Toast

A Sonner toast, bottom right, for confirmations and undo. Never for errors that need action.

**Props:** `title`, `description`, `tone` = `success` | `info` | `warning` | `danger`, `icon`, `action` (label of an `outline` button).

- Pair every destructive or decision action with Undo for 6 seconds (Approve, Dismiss flag, Move folder). **How Undo works:** the action shows as done right away, but it's only saved when the 6 seconds are up. Undo cancels it before anything is written, because decisions and the audit log can't be edited afterwards.
- Show one at a time; new ones replace old. `shadow-popover`, `radius-lg`, enter with `duration-base` and `ease-out`.
- Errors that block work go in a `Banner` in the affected pane instead.

### Feedback: empty, loading, error

#### EmptyState

What a list or pane shows when there is nothing in it: an icon, one line of title, one line of explanation and an optional action.

**Props:** `icon` (Lucide name), `title`, `description`, `action` (a Button).

- Say why it's empty and what happens next. Examples: "You're all caught up", "No issues found. You can still add a flag by selecting text in the ad", "Nothing in this folder yet", with a New submission button for submitters.
- Calm, no illustrations: a 40px bordered icon tile on `card`.
- Filtered-to-empty is different from truly empty: offer "Clear filters".

#### Skeleton

Gray placeholder blocks in the shape of the content that is loading. Adboard uses skeletons instead of spinners.

**Props:** `w`, `h` (any CSS length; default 100% × 12px), `r` (radius), `style`.

- Match the real layout: queue rows, flag cards and content paragraphs each have their own skeleton arrangement. See `QueueTable` with `loading`.
- `muted` base with a `duration-slow` shimmer; under reduced motion the shimmer stops and the blocks stay.
- Show skeletons only after 150ms, so fast loads don't flash.

#### Banner

An inline message at the top of a pane: changes requested, waiting on the submitter, load errors, check results.

**Props:** `tone` = `info` | `warning` | `danger` | `success` | `neutral`; `title`; children (description); `action` (usually an `outline` small Button); `icon` to override; `progress` (indeterminate 2px bar, used by `CheckStatus`).

- The tone fills (`*-bg` with `*-border`) and the icon carry meaning. The title is `foreground` 500; the description is `muted-foreground`.
- Banners belong to the pane they describe (the content pane or the flags panel), never page-wide.
- Errors say what happened, in plain words, and offer the way out (Try again, Upload again). Never show error codes or technical terms.
- Banners aren't dismissible when they describe a state the user must resolve.

## Screens

### /submissions/[id] (review mode)

The submission page in review mode, the heart of the product. A reviewer gets through it as one loop, and the filled button always shows the next step.

**The loop:** Start next review (queue) → the page opens on the first flag to review → **Confirm** (filled on the selected card) or **Dismiss** (with a short reason) → the next flag is selected automatically → once every flag is reviewed, **Request changes** fills (or **Approve & next** if every flag is closed) → the next submission opens, with an Undo toast.

- **Header:** breadcrumbs (nearest folder only), title, status, "High risk · 7", and the decisions on the right. A chip says what's left ("1 flag to review, 2 issues to fix").
- **Re-reviews open on what changed.** For version 2 and later, "Showing changes" is on by default: removed words struck through, new words underlined, with flags still highlighted inside. Flags that weren't in the last version say "New".
- **Toolbar** above the content: the version menu, "Showing changes", who sent it and when, and the check status.
- **Flags panel:** "Reviewed 1 of 3" with a progress bar, then the flags to review (only the selected one expanded), then closed flags behind "Show closed". When every flag is reviewed, a green note at the top names the next step.
- **Dismiss** asks for a short reason, which the submitter sees. **Request changes** lists the confirmed flags going back (each already explains the problem and the fix), takes an optional note, and ends with "Send and open next".
- **Keyboard:** J/K move between flags, C confirms, D dismisses, Esc clears the selection. Shown only in tooltips.
- **States:** Reviewing, Checking (rule flags show while AI review is still reading), AI review failed (rule flags still usable), Dismissing a flag, All flags reviewed, Requesting changes, Ready to approve, Opening the next one (skeleton plus toast with Undo).

Mockup: `screens/submission-review.html`

### /queue

The review queue: the reviewer's home. A saved view (My queue, Unassigned, High risk, From partners) of submissions, overdue first, then riskiest.

- **Up next** (\`NextUp\`) sits at the top: the next submission, why it's next ("Overdue, waiting 3 days", "1 flag left from version 2") and the page's one filled button, **Start next review**. It opens the item and assigns it to you. This is the main way in; the table is for when you want to choose.
- **Header:** the view name and count, plus one quiet line of progress ("You've reviewed 14 today · 1 overdue").
- **Filters** are dashed "add" chips that turn solid when set. The order is fixed and stated in plain words on the right ("Overdue first, then riskiest").
- **Rows** come from \`QueueTable\`: risk chip, title with workspace and version, product, status, a plain flag count, assignee and how long it has waited. Overdue rows show a red clock. Click a row to open it.
- **States:** Loaded, Loading (skeleton Up next card and rows; the header and filters stay real), and Empty: "You're all caught up" with **Take the next unassigned (7)**, so a reviewer never goes looking for work.

Mockup: `screens/queue.html`

### /submissions/[id] (draft mode)

The submission page in draft mode, for marketers and partner staff: edit, check for issues, fix, send. Shown here after a reviewer asked for changes to version 2.

- **Header:** the nearest folder (higher levels behind "…"), title, status, "Editing version 3", the last check result, **Check for issues** (secondary) and **Send for review** (primary). Sending is never blocked by flags (the reviewer decides), only while a check is running.
- **Editor** (Tiptap) holds the content directly, with the same highlights as review mode so submitters see exactly what was flagged.
- **No banner for "changes requested".** The status badge says it, and the flags panel says who asked and how much is left ("Fix before you send · From Dana Reyes · 3 left"). The header's check line reports the result, so a clean check needs no banner either.
- **Flags panel** is titled "Fix before you send" and lists confirmed flags as `FlagCard` in `draft` mode, written for a marketer: plain titles, a plain category instead of a legal citation. "Use suggested wording" swaps the flagged text for the suggestion, which fades in on `diff-ins-bg`, and shows the card as "Fixed in your draft". That label is only on screen: submitters can reply but can't change a flag's status. The flag's real status changes when the next version is checked (the flagged words are gone, so it becomes "No longer applies") or a reviewer marks it fixed.
- **States:** Changes requested, Checking (a progress banner while the check runs), and Ready to send.
- Address the submitter as "you". Say who sees a reply in the reply box's placeholder, not in a banner.

Mockup: `screens/submission-draft.html`

### New submission modal

The workspace folder view (a partner user's home) with the New submission modal open.

- **Workspace:** the folder tree in the sidebar, and a table of folders and then submissions (name with a content-type icon, status, version, updated, owner). Folders and rows drag and drop with dnd-kit, and folders rename inline. "New submission" is the page's one primary button.
- **Modal** (`lg`, 640px) collects Title, Content type (`ChoiceGroup`: Text, Web page, Email, PDF, Image), Product, Channel and Folder, then the content input for the chosen type: a paste area, a page link, or a drop zone. It confirms with "Create draft" and opens the draft, ready to check for issues.
- The description sets expectations in one sentence: nothing goes to compliance until you send it.

Mockup: `screens/new-submission.html`

### /workspace/[id]

One workspace's page: here, the partner LoanCompareSite as a compliance reviewer sees it. A partner user sees the same page for their own workspace, with "New submission" in the header.

- **Header:** a building icon, the workspace name, a "Partner" tag for partner workspaces, and who's in it (avatars plus "5 people"; the tooltip names them).
- **Tabs** filter by status (All, In review, Changes requested, Approved) with counts. On All, folders are listed first, each with its item count and how many are in review.
- **Rows:** type icon and name, status, open flags (only while in review or waiting on changes, otherwise "—"), version, last update, and the person who sent it.
- **States:** Loaded; Loading (six skeleton rows under real tabs); Empty, with copy that says where new work will appear; Nothing with this status, which offers "Show all"; Couldn't load, a banner with Try again.

Mockup: `screens/workspace.html`

### /dashboard

The compliance manager's view of the team: how much is waiting, how fast decisions happen, how often work passes first time, what goes wrong most, and who has what.

- **Filters** sit in one row at the top, date range first ("Last 30 days"), then workspace. "Export audit log" downloads a CSV of every decision and comment for the chosen range and workspace.
- **Four stat tiles:** Waiting for review, Median time to a decision, Approved on the first try, Reviewed. Each change names the period it compares to; green or red is backed by an arrow and words.
- **Charts** are one color each, with no legends: Reviewed each week (columns with a dashed goal line), Most common issues and Who has what (ranked bars; Unassigned is the lighter bar). Hover or focus any bar for details. Every chart has a Table button.
- **Waiting longest** lists the five oldest submissions. Anything past the 2-day goal says "overdue" in red with a clock icon.
- **States:** Loaded; Loading (skeleton tiles and charts in place); No data yet (dashes in the tiles and a plain sentence in each chart); Couldn't load, a banner that says the queue itself is fine.

Mockup: `screens/dashboard.html`

### /scorecards

Partner scorecards for the affiliate manager: compare all partners in one table, then open one to see where it struggles.

- **Table:** sent, approved on the first try, versions before approval, turnaround and most common issue. A rate under 50% gets a warning icon as well as warning color.
- **Selected partner** (click a row): a warning banner in plain words when it needs attention, three stat tiles each compared with the all-partner average, a monthly approval chart with a dashed "All partners" line, and the partner's most common issues.
- "Open workspace" goes to that partner's workspace. "Add partner" creates a partner workspace and invites its first user.
- **States:** Loaded; Loading; New partner ("Not enough to score yet", which fills in after 5 decisions); Couldn't load.
- The sidebar here is the affiliate manager's: no review queue, just partner workspaces and reports.

Mockup: `screens/scorecards.html`

### /settings

The one settings page, kept deliberately simple: it isn't the focus of the product. Two tabs: People and Workspaces. Only the compliance manager and affiliate manager see it.

- **People:** everyone with access: name, email, role, workspaces. Roles are plain text (no inline role editing). Below the table, "Waiting to accept" lists open invites with **Copy link** and **Cancel**.
- **Invite person** opens a small modal: one email, a role (the compliance manager picks a staff role; the affiliate manager invites partner users), and for partner users their workspace. It ends by showing the invite link with **Copy link**; the inviter sends it themselves (there's no invite email yet). The link works for 24 hours; a new one can be copied any time while the invite is waiting.
- **Workspaces:** the ClearPath workspace and one per partner, with people counts. **New partner workspace** and **Add person** (an existing user, picked from a list) are the only actions.
- **States:** each tab loaded, Loading (skeleton rows), Couldn't load.

Mockup: `screens/settings.html`

### /login and the accept-invite page

Sign in (/login) and accepting an invite (/auth/invite). Adboard is invite-only, so there is no sign-up link. The footer says how to get access.

- **Sign in:** work email, password (with a show/hide button), one full-width primary button. No "Forgot password?" yet (deferred).
- **Wrong password:** a banner that doesn't say which field was wrong, and the password field marked invalid.
- **Too many attempts:** "Too many attempts. Wait a few minutes and try again." (Supabase limits sign-in attempts; don't promise an exact number or time.)
- **Accept invite:** kept simple: the email, role and workspace (read-only), your name, and a new password with one live check (at least 12 characters).
- **Invite link expired** (it works for 24 hours: "Ask the person who invited you for a new link"), and **Can't reach**, a banner that says the problem is on our side.

Mockup: `screens/login.html`

## Decisions that differ from DESIGN_BRIEF.md

- **Plain language over the brief's shorthand.** Users are non-technical, so the UI says "Version 2" (not v2), "Compare versions" (not a diff icon), "Check for issues", "Send for review", "Started reviewing" (not Claim) and "From partners" (the brief's "Affiliates" saved view).
- **Flag status labels:** To review / Confirmed / Fixed / Dismissed / No longer applies. The data values stay open / confirmed / resolved / dismissed / outdated.
- **Flag source:** only AI ("AI review") and manual ("Added by Dana Reyes") are labeled on cards. Rule-check flags carry no tag, since that's the default.
- **The review loop is more directed than the brief.** The queue leads with an Up next card and one filled button, Start next review (which also assigns the item). Confirm or dismiss selects the next flag on its own; Approve reads "Approve & next" and every decision opens the next item with an Undo toast. Overdue work (past 2 days) sorts first. Re-reviews open with changes shown. The brief's Claim action is folded into Start next review.
- **Flag titles are plain** ("Payment shown without APR", "Suggests approval is guaranteed", "Lender not named"); the regulation and citation sit underneath.
- **Submission header** holds only identity and decisions (breadcrumbs, title, status, risk, decision buttons). The version menu, Compare versions, who sent it and check status move into a toolbar above the content, instead of the brief's `Title — vX ⌄` header.
- **Breadcrumbs** show only the nearest folder; higher levels collapse into a "…" menu.
- **Only the selected flag card expands.** Others show title, severity and a two-line explanation.
- **No code font.** Geist only; numbers use tabular figures.
- **Keyboard shortcuts** (⌘K, J/K, Esc, ⌘Enter) still exist, but on screen only the sidebar Search shows ⌘K. The rest are in tooltips.
- **Risk score** is a tinted chip ("High risk · 7" on the submission page, just the number in rows): 1–3 neutral, 4–6 warning, 7–10 danger.
- **Charts** are single-color (`chart`), with a Table view on every chart; status colors are never used as series colors. The brief names D3 for charts; the designs are simple enough for plain SVG/D3.
- **Rule library (/rules)** was marked "later" in the brief and has no mockup.

## Build review changes (after sign-off)

Changes made when checking this design against the data model, Supabase and the build plan. Where a mockup in `screens/` disagrees, this document wins.

- **Settings** is two tabs (People, Workspaces) and stays simple: no notification preferences tab, no inline role editing, one email per invite.
- **Invites are a copyable link,** not an email ("Copy link" replaces "Resend"). Links work for 24 hours, not 7 days.
- **Accept invite** lives at `/auth/invite` and doesn't show who invited you.
- **Sign in** has no "Forgot password?" yet, and the too-many-attempts message doesn't promise a number or time.
- **Passwords** need at least 12 characters; there's no common-password check.
- **Notifications popover** has no "View all" page.
- **Undo** holds the action for 6 seconds before saving it (see Toast).
- **"Fixed" in draft mode** is "Fixed in your draft", an on-screen label only (see the draft screen).
- **Reopen** works on dismissed and confirmed flags, not on flags that no longer apply.
- **Reject** always needs a reason.
- **Font:** the app switches from the scaffold's Inter and Geist Mono to Geist only.
