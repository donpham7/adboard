import { mkdirSync } from "node:fs"
import { join } from "node:path"

import { expect, test, type Browser, type Page } from "@playwright/test"

// Local seed people (supabase/seed.sql). The password is the seed's, for the local stack only.
const PASSWORD = process.env.E2E_PASSWORD ?? "localdev-password"
const MARKETER = "marketer@clearpath.test"
const REVIEWER = "reviewer@clearpath.test"
const CLEARPATH_WORKSPACE = "10000000-0000-4000-a000-000000000001"

// Set PROOF_DIR to keep a screenshot of each step.
async function snap(page: Page, name: string) {
  const dir = process.env.PROOF_DIR
  if (!dir) return
  await page.waitForLoadState("networkidle")
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: join(dir, `${name}.png`) })
}

async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext()
  const page = await context.newPage()
  // Wait for the page's scripts, or the form posts before React picks up what was typed.
  await page.goto("/login", { waitUntil: "networkidle" })
  await page.getByLabel("Work email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.getByLabel("Password", { exact: true }).press("Enter")
  await expect(page).not.toHaveURL(/\/login/)
  return page
}

/** Replaces everything in the draft's editor with this copy. */
async function writeCopy(page: Page, title: string, copy: string) {
  const editor = page.getByLabel(`${title} copy`)
  await editor.click()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type(copy)
}

async function send(page: Page, version: number) {
  await page.getByRole("button", { name: "Send for review" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Send for review" }).click()
  await expect(page.getByText(new RegExp(`Version ${version} · Sent by`))).toBeVisible({ timeout: 120_000 })
}

/** A decision is saved, then the next review (or the queue) opens. */
async function waitForDecisionSaved(page: Page, url: string) {
  await expect(page).not.toHaveURL(new RegExp(`${url}$`), { timeout: 20_000 })
}

/** Dismisses every flag still waiting for review, with a reason. */
async function dismissTheRest(page: Page) {
  const waiting = page.getByRole("article").filter({ hasText: "To review" })
  while ((await waiting.count()) > 0) {
    const before = await waiting.count()
    await waiting.first().getByRole("button", { name: "Dismiss", exact: true }).click()
    await page.getByRole("dialog").getByLabel("Why doesn’t it apply?").fill("Fine for this banner.")
    await page.getByRole("dialog").getByRole("button", { name: "Dismiss flag" }).click()
    await expect(waiting).toHaveCount(before - 1)
  }
}

test("an ad goes from draft, to changes requested with suggested wording, to approved", async ({ browser }) => {
  const title = `E2E personal loan banner ${Date.now()}`

  // The marketer writes an ad with a phrase the rules always catch, and sends it.
  const marketer = await signIn(browser, MARKETER)
  await marketer.goto(`/workspace/${CLEARPATH_WORKSPACE}`)
  await marketer.getByRole("button", { name: "New submission" }).click()
  const dialog = marketer.getByRole("dialog")
  await dialog.getByLabel("Title").fill(title)
  await dialog.getByLabel("Product").selectOption("personal_loan")
  await dialog.getByLabel("Where it will run").selectOption("display_ad")
  await dialog.getByRole("button", { name: "Create draft" }).click()
  await expect(marketer).toHaveURL(/\/submissions\/[0-9a-f-]{36}$/)
  const url = new URL(marketer.url()).pathname

  await writeCopy(marketer, title, "Guaranteed approval on loans up to $40,000. Apply today.")
  await send(marketer, 1)
  await snap(marketer, "1-marketer-sent-version-1")

  // The reviewer confirms that flag, asks Claude for wording that fixes it, settles on their
  // own, and sends it back.
  const reviewer = await signIn(browser, REVIEWER)
  await reviewer.goto(url)
  const guaranteed = reviewer.getByRole("article").filter({ hasText: "Promises guaranteed approval" }).first()
  await expect(guaranteed).toBeVisible()
  await guaranteed.getByRole("button", { name: "Confirm" }).click()
  await expect(guaranteed).not.toContainText("To review")

  // They flag words the check missed, and Claude writes wording for that flag.
  const today = await reviewer.locator(".ProseMirror").evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent?.indexOf("today") ?? -1
      if (at < 0) continue
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + "today".length)
      const box = range.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    }
    return null
  })
  expect(today).not.toBeNull()
  await reviewer.mouse.dblclick(today!.x, today!.y)
  await reviewer.getByRole("button", { name: "Add flag" }).click()
  const addFlag = reviewer.getByRole("dialog")
  await addFlag.getByLabel("What’s wrong").selectOption({ label: "Misleading or unsupported claim" })
  await addFlag.getByRole("button", { name: "Add flag" }).click()
  const added = reviewer.getByRole("article").filter({ hasText: "Added by Priya Nair" })
  await expect(added).toContainText("Claude is writing suggested wording")
  await expect(added).not.toContainText("Claude is writing suggested wording", { timeout: 90_000 })
  await expect(added).toContainText("Suggested wording")
  await reviewer.getByRole("tab", { name: "Activity" }).click()
  await expect(reviewer.getByText(/Claude suggested wording for flag/)).toBeVisible()
  await snap(reviewer, "1a-reviewer-added-flag-claude-wording")
  await reviewer.getByRole("tab", { name: /Flags/ }).click()
  await dismissTheRest(reviewer)

  // Open its card (confirming moved the selection on to the next flag).
  const header = guaranteed.locator("button[aria-expanded]").first()
  if ((await header.getAttribute("aria-expanded")) !== "true") await header.click()
  await guaranteed.getByRole("button", { name: /Edit wording|Write suggested wording/ }).click()
  const wording = guaranteed.getByLabel(/Suggested wording/)
  await guaranteed.getByRole("button", { name: "Suggest with Claude" }).click()
  await expect(wording).toBeEnabled({ timeout: 90_000 })
  await expect(wording).not.toHaveValue("")
  await snap(reviewer, "2a-reviewer-claude-suggested-wording")
  await wording.fill("Fast decisions")
  await guaranteed.getByRole("button", { name: "Save wording" }).click()
  await expect(guaranteed).toContainText("Suggested wording · by Priya Nair")
  await expect(guaranteed).toContainText("Fast decisions")
  await expect(reviewer.getByRole("button", { name: "Request changes" })).toBeEnabled()
  await snap(reviewer, "2-reviewer-confirmed-flag")
  await reviewer.getByRole("button", { name: "Request changes" }).click()
  await reviewer.getByRole("dialog").getByLabel(/Note to/).fill("Please take out the approval promise.")
  await reviewer.getByRole("dialog").getByRole("button", { name: "Send and open next" }).click()
  await expect(reviewer.getByRole("dialog")).toBeHidden()
  await waitForDecisionSaved(reviewer, url)

  // The marketer is told and opens it: the reviewer's wording is already in the copy, marked.
  // They can put the original back and use the wording again, then send version 2.
  await marketer.goto(url)
  const copy = marketer.getByLabel(`${title} copy`)
  await expect(copy).toBeVisible()
  await expect(marketer.locator("[data-sonner-toast]").filter({ hasText: "Changes requested" })).toBeVisible()
  await expect(marketer.getByText(/Their suggested wording is already in your copy/)).toBeVisible()
  await expect(copy).toContainText(/Fast decisions\d* on loans up to \$40,000\./)
  await expect(copy.locator(".flag-highlight")).toHaveText("Fast decisions")
  const toFix = marketer.getByRole("article").filter({ hasText: "Promises guaranteed approval" })
  await expect(toFix).toContainText("Suggested wording · by Priya Nair")
  await expect(toFix).toContainText("In your copy now")
  await snap(marketer, "3-marketer-wording-already-in")

  await toFix.getByRole("button", { name: "Put back the original" }).click()
  await expect(copy.locator(".flag-highlight")).toHaveText(/guaranteed approval/i)
  await toFix.getByRole("button", { name: "Use this wording" }).click()
  await expect(copy).toContainText(/Fast decisions\d* on loans up to \$40,000\./)
  await expect(copy.locator(".flag-highlight")).toHaveText("Fast decisions")
  await expect(toFix).toContainText("In your copy now")
  await expect(marketer.getByText("Saved", { exact: true })).toBeVisible()
  await snap(marketer, "3a-marketer-used-the-wording")
  await send(marketer, 2)
  await snap(marketer, "4-marketer-sent-version-2")

  // The reviewer sees the promise marked fixed, clears anything else, and approves.
  await reviewer.goto(url)
  await expect(reviewer.getByText(/Version 2 · Sent by/)).toBeVisible()
  await expect(reviewer.getByText(/Fixed in this version/)).toBeVisible()
  await dismissTheRest(reviewer)
  await snap(reviewer, "5-reviewer-ready-to-approve")
  await reviewer.getByRole("button", { name: /^Approve/ }).click()
  await waitForDecisionSaved(reviewer, url)
  await expect(reviewer.locator("[data-sonner-toast]").filter({ hasText: "Approved" })).toBeVisible()
  await snap(reviewer, "5a-reviewer-approved-next-opens")

  // The marketer gets the approval.
  await marketer.goto(url)
  await expect(marketer.locator("[data-sonner-toast]").filter({ hasText: "Approved" })).toBeVisible()
  await expect(marketer.getByText(/Version 2 · Sent by/)).toBeVisible()
  await expect(marketer.getByText("Approved", { exact: true }).first()).toBeVisible()
  await snap(marketer, "6-marketer-approved-toast")
})
