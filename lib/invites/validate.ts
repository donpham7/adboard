import { invitableRoles, inviteNeedsWorkspace, type Role } from "@/lib/auth/roles"

export const MIN_PASSWORD_LENGTH = 12

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type InviteInput = { email: string; role: Role; workspaceId: string | null }
export type InviteFieldErrors = Partial<Record<"email" | "role" | "workspace", string>>

/** Checks an invite form against what the inviter's role allows. */
export function parseInvite(
  inviterRole: Role,
  form: { email: unknown; role: unknown; workspaceId: unknown }
): { ok: true; value: InviteInput } | { ok: false; errors: InviteFieldErrors } {
  const errors: InviteFieldErrors = {}
  const email = typeof form.email === "string" ? form.email.trim().toLowerCase() : ""
  if (!EMAIL.test(email)) errors.email = "Enter an email address, like name@company.com."

  const allowed = invitableRoles(inviterRole)
  const role = allowed.find((r) => r === form.role)
  if (!role) errors.role = "Choose a role."

  const workspaceId =
    typeof form.workspaceId === "string" && form.workspaceId ? form.workspaceId : null
  if (role && inviteNeedsWorkspace(role) && !workspaceId) {
    errors.workspace = "Choose the partner workspace they’ll work in."
  }

  if (Object.keys(errors).length || !role) return { ok: false, errors }
  return {
    ok: true,
    value: { email, role, workspaceId: inviteNeedsWorkspace(role) ? workspaceId : null },
  }
}

export type AcceptFieldErrors = Partial<Record<"name" | "password", string>>

export function parseAccept(form: {
  name: unknown
  password: unknown
}): { ok: true; name: string; password: string } | { ok: false; errors: AcceptFieldErrors } {
  const errors: AcceptFieldErrors = {}
  const name = typeof form.name === "string" ? form.name.trim() : ""
  const password = typeof form.password === "string" ? form.password : ""
  if (!name) errors.name = "Enter your name, as your colleagues know you."
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  }
  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, name, password }
}
