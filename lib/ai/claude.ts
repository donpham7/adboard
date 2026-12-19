import "server-only"

import { readFile } from "node:fs/promises"
import path from "node:path"

import Anthropic from "@anthropic-ai/sdk"
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod"

import { buildPrompt, PROMPT_VERSION, ReviewOutput, type ReviewInput } from "@/lib/ai/review"
import { buildWordingPrompt, cleanWording, WordingOutput, type WordingInput } from "@/lib/ai/wording"

// Calls Claude for the check pipeline. Up to 3 attempts; after that the caller keeps the
// rule findings with their general wording and marks the AI check as not finished.

export const AI_MODEL = "claude-opus-5-5"
export { PROMPT_VERSION }

const ATTEMPTS = 3
const ATTEMPT_TIMEOUT_MS = 60_000

export type Ask = (prompt: { system: string; user: string }) => Promise<{ output: ReviewOutput; model: string }>

export type AiResult =
  | { ok: true; output: ReviewOutput; model: string; attempts: number }
  | { ok: false; error: string; attempts: number }

export class Unrecoverable extends Error {}

const callClaude: Ask = async ({ system, user }) => {
  const client = new Anthropic({ maxRetries: 0, timeout: ATTEMPT_TIMEOUT_MS })
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 8000,
    // A declined request is re-run on Anthropic's recommended fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(ReviewOutput) },
    system,
    messages: [{ role: "user", content: user }],
  })
  if (response.stop_reason === "refusal") throw new Unrecoverable("Claude declined to review this ad")
  if (response.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off")
  if (!response.parsed_output) throw new Error("Claude's answer couldn't be read")
  return { output: response.parsed_output, model: response.model }
}

/** Asks Claude to review the ad, retrying up to 3 attempts in all. Never throws. */
export async function reviewWithClaude(input: ReviewInput, ask: Ask = callClaude): Promise<AiResult> {
  const prompt = buildPrompt(input)
  let error = "unknown error"
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const { output, model } = await ask(prompt)
      return { ok: true, output, model, attempts: attempt }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      console.error(`AI check attempt ${attempt} failed:`, error)
      if (!retryable(e) || attempt === ATTEMPTS) return { ok: false, error, attempts: attempt }
      await new Promise((r) => setTimeout(r, attempt * 1000))
    }
  }
  return { ok: false, error, attempts: ATTEMPTS }
}

export type AskWording = (prompt: { system: string; user: string }) => Promise<WordingOutput>

const WORDING_ATTEMPTS = 2
const WORDING_TIMEOUT_MS = 30_000

const callClaudeForWording: AskWording = async ({ system, user }) => {
  const client = new Anthropic({ maxRetries: 0, timeout: WORDING_TIMEOUT_MS })
  const response = await client.beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(WordingOutput) },
    system,
    messages: [{ role: "user", content: user }],
  })
  if (response.stop_reason === "refusal") throw new Unrecoverable("Claude declined to suggest wording")
  if (response.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off")
  if (!response.parsed_output) throw new Error("Claude's answer couldn't be read")
  return response.parsed_output
}

/** Asks Claude for wording that fixes one flag, retrying once. Never throws. */
export async function wordingWithClaude(
  input: WordingInput,
  ask: AskWording = callClaudeForWording,
): Promise<{ ok: true; wording: string } | { ok: false; error: string }> {
  const prompt = buildWordingPrompt(input)
  let error = "unknown error"
  for (let attempt = 1; attempt <= WORDING_ATTEMPTS; attempt++) {
    try {
      const wording = cleanWording((await ask(prompt)).wording)
      if (wording) return { ok: true, wording }
      error = "Claude returned no wording"
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      console.error(`Suggest wording attempt ${attempt} failed:`, error)
      if (!retryable(e)) break
    }
  }
  return { ok: false, error }
}

export function retryable(e: unknown): boolean {
  if (e instanceof Unrecoverable) return false
  // A bad key or a malformed request fails the same way every time.
  if (e instanceof Anthropic.AuthenticationError) return false
  if (e instanceof Anthropic.PermissionDeniedError) return false
  if (e instanceof Anthropic.BadRequestError) return false
  return true
}

let regulations: Promise<string> | null = null

/** REGULATIONS.md from "Current regulatory context" up to "Sources": the plain-words rules. */
export function loadRegulations(): Promise<string> {
  regulations ??= readFile(path.join(process.cwd(), "REGULATIONS.md"), "utf8")
    .then((md) => {
      const start = md.indexOf("## Current regulatory context")
      const end = md.indexOf("## Sources")
      return md.slice(start < 0 ? 0 : start, end < 0 ? undefined : end).trim()
    })
    .catch((e) => {
      regulations = null
      throw e
    })
  return regulations
}
