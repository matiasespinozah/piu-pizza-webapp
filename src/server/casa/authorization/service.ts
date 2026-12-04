import "server-only"

import { createHash } from "node:crypto"

import { type Transaction } from "firebase-admin/firestore"

import { CasaAccessError } from "@/lib/casa/access"
import {
  assertCasaAccess,
  assertCasaOwner,
  ordinaryPermissions,
  parseCasaIdentity,
  parseCasaMembership,
  requireWorkerUid,
  type CasaIdentity,
  type CasaMembership,
} from "@/lib/casa/membership"
import { type CasaTemplate } from "@/lib/casa/permissions"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { isVerifiedCasaIdentity } from "@/lib/casa/verified"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

type MembershipChange = "grant" | "permissions" | "suspend" | "restore" | "revoke"

function db() {
  assertCasaDataTarget()
  return getDb()
}

function requireVerified(value: unknown) {
  if (!isVerifiedCasaIdentity(value)) throw new CasaAccessError("invalid-identity")
  return parseCasaIdentity(value)
}

function membershipRef(uid: string) {
  return casaDocumentRef("memberships", requireWorkerUid(uid))
}

async function readMembership(tx: Transaction, uid: string) {
  const snap = await tx.get(membershipRef(uid))
  if (!snap.exists) return null
  return parseCasaMembership(uid, snap.data())
}

function writeMembership(tx: Transaction, membership: CasaMembership) {
  tx.set(membershipRef(membership.uid), {
    fixture: true,
    purpose: "test",
    ...membership,
  })
}

function writeAudit(
  tx: Transaction,
  actor: CasaIdentity,
  membership: CasaMembership,
  action: MembershipChange,
  before: readonly string[],
  after: readonly string[],
) {
  const id = createHash("sha256").update(`${membership.uid}:${membership.revision}`).digest("hex").slice(0, 40)
  tx.set(casaDocumentRef("auditLogs", id), {
    fixture: true,
    purpose: "test",
    kind: "membership",
    actorUid: actor.uid,
    targetUid: membership.uid,
    branchId: membership.branchId,
    action,
    before,
    after,
    revision: membership.revision,
    at: membership.updatedAt,
  })
}

async function mutate(
  actorInput: unknown,
  uid: string,
  expectedRevision: number | null,
  change: MembershipChange,
  next: (current: CasaMembership | null, stamp: string) => CasaMembership,
) {
  const actor = assertCasaOwner(requireVerified(actorInput))
  const target = requireWorkerUid(uid)
  if (target === actor.uid) throw new CasaAccessError("escalation")
  let saved!: CasaMembership
  await db().runTransaction(async (tx) => {
    assertCasaOwner(actor)
    const current = await readMembership(tx, target)
    const revision = current?.revision ?? 0
    if (expectedRevision !== null && revision !== expectedRevision) throw new CasaAccessError("stale-revision")
    if (change === "grant" && current && current.status !== "revoked") throw new CasaAccessError("stale-revision")
    const stamp = new Date().toISOString()
    const membership = next(current, stamp)
    writeMembership(tx, membership)
    writeAudit(tx, actor, membership, change, current?.permissions ?? [], membership.permissions)
    saved = membership
  })
  return saved
}

async function grantCasaMembership(actor: unknown, input: { uid: string; template: CasaTemplate; permissions?: readonly string[] }) {
  const permissions = ordinaryPermissions(input.template, input.permissions ?? [])
  return mutate(actor, input.uid, null, "grant", (current, stamp) => ({
    uid: requireWorkerUid(input.uid),
    branchId: "casa-piu",
    template: input.template,
    permissions,
    status: "active",
    revision: (current?.revision ?? 0) + 1,
    grantedBy: parseCasaIdentity(actor).uid,
    updatedBy: parseCasaIdentity(actor).uid,
    createdAt: current?.createdAt ?? stamp,
    updatedAt: stamp,
  }))
}

async function updateCasaMembership(
  actor: unknown,
  input: { uid: string; template: CasaTemplate; permissions?: readonly string[]; expectedRevision: number },
) {
  const permissions = ordinaryPermissions(input.template, input.permissions ?? [])
  return mutate(actor, input.uid, input.expectedRevision, "permissions", (current, stamp) => {
    if (!current) throw new CasaAccessError("no-membership")
    return {
      ...current,
      template: input.template,
      permissions,
      status: "active",
      revision: current.revision + 1,
      updatedBy: parseCasaIdentity(actor).uid,
      updatedAt: stamp,
    }
  })
}

async function suspendCasaMembership(actor: unknown, uid: string, expectedRevision: number) {
  return mutate(actor, uid, expectedRevision, "suspend", (current, stamp) => {
    if (!current || current.status !== "active") throw new CasaAccessError("no-membership")
    return { ...current, status: "suspended", revision: current.revision + 1, updatedBy: parseCasaIdentity(actor).uid, updatedAt: stamp }
  })
}

async function restoreCasaMembership(actor: unknown, uid: string, expectedRevision: number) {
  return mutate(actor, uid, expectedRevision, "restore", (current, stamp) => {
    if (!current || current.status !== "suspended") throw new CasaAccessError("no-membership")
    return { ...current, status: "active", revision: current.revision + 1, updatedBy: parseCasaIdentity(actor).uid, updatedAt: stamp }
  })
}

async function revokeCasaMembership(actor: unknown, uid: string, expectedRevision: number) {
  return mutate(actor, uid, expectedRevision, "revoke", (current, stamp) => {
    if (!current || current.status === "revoked") throw new CasaAccessError("no-membership")
    return {
      ...current,
      status: "revoked",
      permissions: [],
      revision: current.revision + 1,
      updatedBy: parseCasaIdentity(actor).uid,
      updatedAt: stamp,
    }
  })
}

async function resolveCasaMembership(uid: string) {
  requireWorkerUid(uid)
  const snap = await membershipRef(uid).get()
  if (!snap.exists) return null
  return parseCasaMembership(uid, snap.data())
}

async function authorizeCasaWrite(actor: unknown, permission: string, tx: Transaction) {
  const identity = requireVerified(actor)
  const membership = identity.globalOwner ? null : await readMembership(tx, identity.uid)
  assertCasaAccess(identity, permission, membership)
  return identity
}

async function requireCasaPermission(actor: unknown, permission: string) {
  const identity = requireVerified(actor)
  const membership = identity.globalOwner ? null : await resolveCasaMembership(identity.uid)
  assertCasaAccess(identity, permission, membership)
  return { uid: identity.uid, revision: membership?.revision ?? 0 }
}

/**
 * La membresía se lee dentro de la misma transacción que la escritura.
 * `work` solo puede usar esa transacción: un intento abortado no debe dejar efectos.
 */
async function runCasaAuthorized<T>(actor: unknown, permission: string, work: (uid: string, tx: Transaction) => Promise<T> | T) {
  const identity = requireVerified(actor)
  let result = undefined as T
  await db().runTransaction(async (tx) => {
    const membership = identity.globalOwner ? null : await readMembership(tx, identity.uid)
    assertCasaAccess(identity, permission, membership)
    result = await work(identity.uid, tx)
  })
  return result
}

export {
  authorizeCasaWrite,
  grantCasaMembership,
  requireCasaPermission,
  resolveCasaMembership,
  restoreCasaMembership,
  revokeCasaMembership,
  runCasaAuthorized,
  suspendCasaMembership,
  updateCasaMembership,
}
