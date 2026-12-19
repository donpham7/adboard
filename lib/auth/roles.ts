import type { Database } from "@/lib/supabase/database.types"

export type Role = Database["public"]["Enums"]["user_role"]

/** Plain-language role names (design: everyday words). */
export const ROLE_LABEL: Record<Role, string> = {
  compliance_manager: "Compliance manager",
  compliance_reviewer: "Compliance reviewer",
  marketer: "Marketer",
  affiliate_manager: "Affiliate manager",
  affiliate_user: "Partner user",
}

/** One-line explanation shown under each role when inviting. */
export const ROLE_HINT: Record<Role, string> = {
  compliance_manager:
    "Reviews submissions, sees reports, and manages people and workspaces.",
  compliance_reviewer: "Reviews submissions and decides what can go out.",
  marketer: "Writes ClearPath's marketing and sends it for review.",
  affiliate_manager: "Looks after partner workspaces and invites partner users.",
  affiliate_user: "Sends their company's marketing to ClearPath for review.",
}

export function isCompliance(role: Role) {
  return role === "compliance_reviewer" || role === "compliance_manager"
}

/**
 * Who writes marketing and sends it for review: marketers and partner users.
 * Compliance staff review; affiliate managers look after partners.
 */
export function canCreateSubmissions(role: Role) {
  return role === "marketer" || role === "affiliate_user"
}

/** Who sees /settings (and the Settings link). */
export function canManagePeople(role: Role) {
  return role === "compliance_manager" || role === "affiliate_manager"
}

/** The Rules and Product terms tabs in /settings. */
export function canManageRules(role: Role) {
  return role === "compliance_manager"
}

export function canSeeDashboard(role: Role) {
  return role === "compliance_manager"
}

/** Scorecards: the affiliate manager's page; compliance staff can view it too. */
export function canSeeScorecards(role: Role) {
  return role === "affiliate_manager" || isCompliance(role)
}

/**
 * Roles this person may invite. Mirrors private.can_invite in the database,
 * which is what actually enforces it.
 */
export function invitableRoles(role: Role): Role[] {
  switch (role) {
    case "compliance_manager":
      return ["compliance_reviewer", "compliance_manager", "marketer", "affiliate_manager"]
    case "affiliate_manager":
      return ["affiliate_user"]
    default:
      return []
  }
}

/**
 * Who this person can add to a partner workspace: compliance managers add
 * marketers and partner users; affiliate managers add partner users.
 */
export function addableToPartnerWorkspace(role: Role): Role[] {
  switch (role) {
    case "compliance_manager":
      return ["marketer", "affiliate_user"]
    case "affiliate_manager":
      return ["affiliate_user"]
    default:
      return []
  }
}

/** Partner users always join one partner workspace. */
export function inviteNeedsWorkspace(role: Role) {
  return role === "affiliate_user"
}

/**
 * Where `/` sends each role. `workspaceId` is the internal workspace for
 * marketers and the person's own partner workspace for partner users.
 */
export function homePath(role: Role, workspaceId: string | null): string {
  switch (role) {
    case "compliance_reviewer":
    case "compliance_manager":
      return "/queue"
    case "affiliate_manager":
      return "/scorecards"
    case "marketer":
    case "affiliate_user":
      return workspaceId ? `/workspace/${workspaceId}` : "/no-workspace"
  }
}
