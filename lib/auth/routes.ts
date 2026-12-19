/** Where unauthenticated visitors are sent. */
export const LOGIN_PATH = "/login"

/** Signs out an account that has no profile and explains why. */
export const NO_ACCESS_PATH = "/auth/no-access"

/** Where invited people accept their invitation and set a password. */
export const INVITE_PATH = "/auth/invite"

/** Where signed-in users land when no (valid) destination was requested. */
export const DEFAULT_AUTHENTICATED_PATH = "/"

/**
 * Routes reachable without a session: the login page and the `/auth/*`
 * callbacks (invite acceptance, email confirmation, sign-out).
 */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === LOGIN_PATH ||
    pathname.startsWith(`${LOGIN_PATH}/`) ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/")
  )
}

/**
 * Turns an untrusted `next` value (from a query string or form field) into a
 * same-origin path to redirect to after sign-in. Anything that could leave the
 * site (absolute URLs, protocol-relative `//host`, backslash tricks) or that
 * would loop back to the login page falls back to the default.
 */
export function safeRedirectPath(next: unknown): string {
  if (typeof next !== "string") return DEFAULT_AUTHENTICATED_PATH
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return DEFAULT_AUTHENTICATED_PATH
  }
  // Reject control characters (e.g. "/\t/evil.com"), which browsers strip.
  if (/[\u0000-\u001f\u007f]/.test(next)) return DEFAULT_AUTHENTICATED_PATH

  const pathname = next.split(/[?#]/, 1)[0]
  if (isPublicPath(pathname)) return DEFAULT_AUTHENTICATED_PATH

  return next
}
