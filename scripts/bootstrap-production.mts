/**
 * Sets up a new Adboard database for production: the base workspaces and one
 * sign-in per role for people evaluating the product.
 *
 *   node --env-file=.env.production.local scripts/bootstrap-production.mts
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the target
 * project (never commit that file). Passwords are typed in while it runs and
 * are never printed or saved. Safe to run again: anything that already exists
 * is left as it is.
 */
import { createInterface } from "node:readline"
import { stdin, stdout } from "node:process"
import { Writable } from "node:stream"

import { createClient } from "@supabase/supabase-js"

type Role =
  | "compliance_manager"
  | "compliance_reviewer"
  | "marketer"
  | "affiliate_manager"
  | "affiliate_user"

const INTERNAL_WORKSPACE = "ClearPath Financial"
const PARTNER_WORKSPACE = "LoanCompareSite"
const MIN_PASSWORD_LENGTH = 12

// Fictional people, one per role (names from the design).
const LOGINS: { role: Role; name: string; email: string; partner?: boolean }[] = [
  { role: "compliance_manager", name: "Morgan Lee", email: "manager@clearpath.test" },
  { role: "compliance_reviewer", name: "Dana Reyes", email: "reviewer@clearpath.test" },
  { role: "marketer", name: "Priya Shah", email: "marketer@clearpath.test" },
  { role: "affiliate_manager", name: "Marcus Bell", email: "affiliates@clearpath.test" },
  {
    role: "affiliate_user",
    name: "Sam Okafor",
    email: "partner@loancomparesite.test",
    partner: true,
  },
]

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (use --env-file).")
  process.exit(1)
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

// Output goes through this stream so password typing can be hidden.
let muted = false
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) stdout.write(chunk)
    done()
  },
})
const rl = createInterface({ input: stdin, output, terminal: stdin.isTTY })

// Lines can arrive before we ask (piped input), so queue them.
const queued: string[] = []
const waiting: ((line: string | null) => void)[] = []
rl.on("line", (line) => {
  const next = waiting.shift()
  if (next) next(line)
  else queued.push(line)
})
rl.on("close", () => {
  for (const next of waiting.splice(0)) next(null)
})

function readLine(prompt: string): Promise<string> {
  stdout.write(prompt)
  if (queued.length) return Promise.resolve(queued.shift()!)
  return new Promise((resolve) => {
    waiting.push((line) => {
      if (line === null) {
        console.error("\nInput ended. Nothing more was changed.")
        process.exit(1)
      }
      resolve(line)
    })
  })
}

async function ask(question: string, fallback?: string) {
  const answer = (await readLine(fallback ? `${question} [${fallback}]: ` : `${question}: `)).trim()
  if (!stdin.isTTY) stdout.write("\n")
  return answer || fallback || ""
}

async function askPassword(question: string): Promise<string> {
  for (;;) {
    muted = true
    const password = await readLine(`${question}: `)
    muted = false
    stdout.write("\n")
    if (password.length >= MIN_PASSWORD_LENGTH) return password
    console.log(`  Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  }
}

function fail(step: string, error: { message: string } | null): never {
  console.error(`\n${step} failed: ${error?.message ?? "unknown error"}`)
  process.exit(1)
}

async function ensureWorkspace(name: string, kind: "internal" | "affiliate") {
  const query = admin.from("workspaces").select("id").eq("kind", kind)
  const { data: existing, error } = await (kind === "internal" ? query : query.eq("name", name))
    .limit(1)
    .maybeSingle()
  if (error) fail(`Looking up the ${name} workspace`, error)
  if (existing) {
    console.log(`  ${name}: already there`)
    return existing.id as string
  }
  const { data, error: insertError } = await admin
    .from("workspaces")
    .insert({ name, kind })
    .select("id")
    .single()
  if (insertError) fail(`Creating the ${name} workspace`, insertError)
  console.log(`  ${name}: created`)
  return data.id as string
}

console.log(`\nAdboard production setup\nTarget: ${new URL(url).host}\n`)
const go = await ask('Type "yes" to set up this project')
if (go.toLowerCase() !== "yes") {
  console.log("Stopped. Nothing was changed.")
  process.exit(0)
}

// Collect everything first, so nothing is half-created if someone stops midway.
const plan: { role: Role; name: string; email: string; partner?: boolean; password?: string }[] = []
console.log("\nSign-ins (press Enter to keep the suggested email):")
for (const login of LOGINS) {
  const email = (await ask(`  ${login.role} email`, login.email)).toLowerCase()
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle()
  if (profile) {
    console.log("    already exists; left as it is")
    plan.push({ ...login, email })
    continue
  }
  const password = await askPassword(`  password for ${email}`)
  plan.push({ ...login, email, password })
}

console.log("\nWorkspaces:")
await ensureWorkspace(INTERNAL_WORKSPACE, "internal")
const partnerId = await ensureWorkspace(PARTNER_WORKSPACE, "affiliate")

console.log("\nSign-ins:")
for (const login of plan) {
  if (!login.password) {
    console.log(`  ${login.email}: already there`)
    continue
  }
  const { data: created, error } = await admin.auth.admin.createUser({
    email: login.email,
    password: login.password,
    email_confirm: true,
    user_metadata: { full_name: login.name },
  })
  if (error || !created.user) fail(`Creating ${login.email}`, error)
  const userId = created.user.id

  // No invitation exists for these accounts, so create the profile directly.
  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id: userId, email: login.email, full_name: login.name, role: login.role })
  if (profileError) fail(`Creating the profile for ${login.email}`, profileError)

  if (login.partner) {
    const { error: memberError } = await admin
      .from("workspace_members")
      .insert({ workspace_id: partnerId, user_id: userId })
    if (memberError) fail(`Adding ${login.email} to ${PARTNER_WORKSPACE}`, memberError)
  }
  console.log(`  ${login.email}: created (${login.role})`)
}

rl.close()
console.log("\nDone. Passwords were not saved anywhere; keep them somewhere safe.")
