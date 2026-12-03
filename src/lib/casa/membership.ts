import { z } from "zod"

import { CasaAccessError } from "@/lib/casa/access"
import { CASA_BRANCH_ID } from "@/lib/casa/ids"
import {
  isCasaPermission,
  isOrdinaryPermission,
  isOwnerPermission,
  permissionsForTemplate,
  type CasaOrdinaryPermission,
  type CasaPermission,
  type CasaTemplate,
  casaTemplates,
} from "@/lib/casa/permissions"

const uidPattern = /^[A-Za-z0-9]{10,128}$/

const casaIdentitySchema = z
  .object({
    authenticated: z.boolean(),
    uid: z.string(),
    account: z.enum(["active", "suspended", "disabled"]),
    session: z.enum(["valid", "invalid", "revoked"]),
    globalOwner: z.boolean(),
    restaurantRole: z.enum(["superadmin", "admin", "mesero"]).nullable(),
    email: z.string().trim().max(200).default(""),
    emailVerified: z.boolean().default(false),
  })
  .strict()

type CasaIdentity = z.infer<typeof casaIdentitySchema>

type CasaMembership = {
  uid: string
  branchId: typeof CASA_BRANCH_ID
  template: CasaTemplate
  permissions: CasaOrdinaryPermission[]
  status: "active" | "suspended" | "revoked"
  revision: number
  grantedBy: string
  updatedBy: string
  createdAt: string
  updatedAt: string
}

function requireWorkerUid(value: unknown) {
  if (typeof value !== "string" || !uidPattern.test(value)) throw new CasaAccessError("invalid-identity")
  return value
}

function parseCasaIdentity(data: unknown): CasaIdentity {
  const parsed = casaIdentitySchema.safeParse(data)
  if (!parsed.success) throw new CasaAccessError("invalid-identity")
  if (parsed.data.authenticated && !uidPattern.test(parsed.data.uid)) throw new CasaAccessError("invalid-identity")
  if (parsed.data.globalOwner && parsed.data.restaurantRole !== "superadmin") throw new CasaAccessError("escalation")
  return parsed.data
}

function parseCasaMembership(uid: string, data: unknown): CasaMembership {
  const schema = z
    .object({
      fixture: z.literal(true),
      purpose: z.literal("test"),
      uid: z.string(),
      branchId: z.literal(CASA_BRANCH_ID),
      template: z.enum(casaTemplates),
      permissions: z.array(z.string()).max(80),
      status: z.enum(["active", "suspended", "revoked"]),
      revision: z.number().int().positive(),
      grantedBy: z.string(),
      updatedBy: z.string(),
      createdAt: z.string().min(1),
      updatedAt: z.string().min(1),
    })
    .strict()
  const parsed = schema.safeParse(data)
  if (!parsed.success || parsed.data.uid !== uid) throw new CasaAccessError("invalid-identity")
  requireWorkerUid(parsed.data.uid)
  requireWorkerUid(parsed.data.grantedBy)
  requireWorkerUid(parsed.data.updatedBy)
  const permissions: CasaOrdinaryPermission[] = []
  for (const permission of parsed.data.permissions) {
    if (isOwnerPermission(permission)) throw new CasaAccessError("escalation")
    if (!isOrdinaryPermission(permission)) throw new CasaAccessError("unknown-permission")
    permissions.push(permission)
  }
  if (parsed.data.status === "revoked") {
    if (permissions.length > 0) throw new CasaAccessError("escalation")
  } else {
    const expected = permissionsForTemplate(parsed.data.template, permissions)
    if (parsed.data.template !== "personalizado" && expected.join("|") !== permissions.join("|")) {
      throw new CasaAccessError("invalid-identity")
    }
  }
  return { ...parsed.data, permissions }
}

function ownerPermissions(): CasaPermission[] {
  return [...permissionsForTemplate("administrador"), "staff.read", "staff.invite", "staff.permissions", "staff.suspend"]
}

function getCasaEffectivePermissions(identity: CasaIdentity, membership: CasaMembership | null): CasaPermission[] {
  if (!identity.authenticated || identity.session !== "valid" || identity.account !== "active") return []
  if (identity.globalOwner) return ownerPermissions()
  if (!membership || membership.uid !== identity.uid || membership.status !== "active") return []
  return [...membership.permissions]
}

function hasCasaPermission(permissions: readonly string[], permission: string) {
  if (!isCasaPermission(permission)) throw new CasaAccessError("unknown-permission")
  return permissions.includes(permission)
}

function assertCasaIdentity(identity: CasaIdentity, branchId: string) {
  if (branchId !== CASA_BRANCH_ID) throw new CasaAccessError("wrong-branch")
  if (!identity.authenticated || identity.uid.length === 0) throw new CasaAccessError("unauthenticated")
  requireWorkerUid(identity.uid)
  if (identity.session === "invalid") throw new CasaAccessError("invalid-session")
  if (identity.session === "revoked") throw new CasaAccessError("revoked-session")
  if (identity.account === "suspended") throw new CasaAccessError("account-suspended")
  if (identity.account === "disabled") throw new CasaAccessError("account-disabled")
}

function assertCasaAccess(identity: CasaIdentity, permission: string, membership: CasaMembership | null, branchId = CASA_BRANCH_ID) {
  assertCasaIdentity(identity, branchId)
  if (!isCasaPermission(permission)) throw new CasaAccessError("unknown-permission")
  if (identity.globalOwner) {
    if (!hasCasaPermission(ownerPermissions(), permission)) throw new CasaAccessError("forbidden")
    return ownerPermissions()
  }
  if (!membership || membership.uid !== identity.uid) throw new CasaAccessError("no-membership")
  if (membership.status === "suspended") throw new CasaAccessError("membership-suspended")
  if (membership.status === "revoked") throw new CasaAccessError("membership-revoked")
  if (!hasCasaPermission(membership.permissions, permission)) throw new CasaAccessError("forbidden")
  return [...membership.permissions]
}

function assertCasaOwner(identity: CasaIdentity, branchId = CASA_BRANCH_ID) {
  assertCasaIdentity(identity, branchId)
  if (!identity.globalOwner) throw new CasaAccessError("forbidden")
  return identity
}

function ordinaryPermissions(template: CasaTemplate, custom: readonly string[] = []) {
  return permissionsForTemplate(template, custom)
}

export {
  assertCasaAccess,
  assertCasaIdentity,
  assertCasaOwner,
  getCasaEffectivePermissions,
  hasCasaPermission,
  ordinaryPermissions,
  ownerPermissions,
  parseCasaIdentity,
  parseCasaMembership,
  requireWorkerUid,
}
export type { CasaIdentity, CasaMembership }
