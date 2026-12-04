/** La autorización de Casa se negó. No abre una ruta de Restaurant. */
class CasaAccessError extends Error {
  readonly code:
    | "unauthenticated"
    | "invalid-session"
    | "revoked-session"
    | "account-suspended"
    | "account-disabled"
    | "wrong-branch"
    | "no-membership"
    | "membership-suspended"
    | "membership-revoked"
    | "forbidden"
    | "unknown-permission"
    | "stale-revision"
    | "escalation"
    | "invalid-identity"

  constructor(
    code: CasaAccessError["code"],
    message = "No autorizado en Casa PIÙ.",
  ) {
    super(message)
    this.name = "CasaAccessError"
    this.code = code
  }
}

export { CasaAccessError }
