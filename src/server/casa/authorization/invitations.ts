import "server-only"

import { createHash, randomBytes } from "node:crypto"

import { CasaAccessError } from "@/lib/casa/access"
import { CASA_BRANCH_ID } from "@/lib/casa/ids"
import { assertCasaOwner, ordinaryPermissions, parseCasaIdentity, parseCasaMembership, requireWorkerUid, type CasaMembership } from "@/lib/casa/membership"
import { casaTemplates, type CasaTemplate } from "@/lib/casa/permissions"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { isVerifiedCasaIdentity } from "@/lib/casa/verified"
import { notifyCasaInvitation } from "@/server/casa/notifications/outbox"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

const inviteLifetimeMs = 48 * 60 * 60 * 1000

function db() {
  assertCasaDataTarget()
  return getDb()
}

function requireVerified(value: unknown) {
  if (!isVerifiedCasaIdentity(value)) throw new CasaAccessError("invalid-identity")
  return parseCasaIdentity(value)
}

function normalizeEmail(value: unknown) {
  if (typeof value !== "string") throw new CasaAccessError("invalid-identity")
  const email = value.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new CasaAccessError("invalid-identity")
  return email
}

function templateOf(value: unknown): CasaTemplate {
  if (typeof value !== "string" || !(casaTemplates as readonly string[]).includes(value)) throw new CasaAccessError("invalid-identity")
  return value as CasaTemplate
}

function tokenId(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new CasaAccessError("forbidden")
  return createHash("sha256").update(token).digest("hex").slice(0, 40)
}

async function createCasaInvitation(actor: unknown, input: { email: string; template: CasaTemplate; permissions?: readonly string[] }) {
  const owner = assertCasaOwner(requireVerified(actor))
  const email = normalizeEmail(input.email)
  const template = templateOf(input.template)
  const permissions = ordinaryPermissions(template, input.permissions ?? [])
  const token = randomBytes(32).toString("hex")
  const stamp = new Date().toISOString()
  const expiresAt = new Date(Date.now() + inviteLifetimeMs).toISOString()
  await db().runTransaction(async (tx) => {
    assertCasaOwner(owner)
    tx.set(casaDocumentRef("invitations", tokenId(token)), {
      fixture: true,
      purpose: "test",
      email,
      branchId: CASA_BRANCH_ID,
      template,
      permissions,
      status: "open",
      createdAt: stamp,
      expiresAt,
      invitedBy: owner.uid,
      acceptedBy: null,
    })
  })
  await notifyCasaInvitation(email, token).catch(() => undefined)
  return { email, expiresAt, token }
}

async function revokeCasaInvitation(actor: unknown, token: string) {
  const owner = assertCasaOwner(requireVerified(actor))
  await db().runTransaction(async (tx) => {
    assertCasaOwner(owner)
    const ref = casaDocumentRef("invitations", tokenId(token))
    const snap = await tx.get(ref)
    if (!snap.exists || snap.get("status") !== "open") throw new CasaAccessError("forbidden")
    tx.set(ref, { ...snap.data(), status: "revoked", revokedBy: owner.uid }, { merge: true })
  })
}

async function revokeCasaInvitationDocument(actor: unknown, id: string) {
  const owner = assertCasaOwner(requireVerified(actor))
  if (!/^[a-f0-9]{40}$/.test(id)) throw new CasaAccessError("forbidden")
  await db().runTransaction(async (tx) => {
    assertCasaOwner(owner)
    const ref = casaDocumentRef("invitations", id)
    const snap = await tx.get(ref)
    if (!snap.exists || snap.get("status") !== "open") throw new CasaAccessError("forbidden")
    tx.set(ref, { ...snap.data(), status: "revoked", revokedBy: owner.uid }, { merge: true })
  })
}

async function acceptCasaInvitation(actor: unknown, token: string) {
  const identity = requireVerified(actor)
  if (!identity.emailVerified || identity.account !== "active" || identity.session !== "valid") throw new CasaAccessError("forbidden")
  const email = normalizeEmail(identity.email)
  const id = tokenId(token)
  let membership!: CasaMembership
  await db().runTransaction(async (tx) => {
    const ref = casaDocumentRef("invitations", id)
    const snap = await tx.get(ref)
    if (!snap.exists) throw new CasaAccessError("forbidden")
    const data = snap.data() ?? {}
    if (data.email !== email) throw new CasaAccessError("forbidden")
    if (data.status !== "open") throw new CasaAccessError("forbidden")
    if (typeof data.expiresAt !== "string" || Date.parse(data.expiresAt) <= Date.now()) throw new CasaAccessError("forbidden")
    const currentSnap = await tx.get(casaDocumentRef("memberships", identity.uid))
    if (currentSnap.exists) {
      const current = parseCasaMembership(identity.uid, currentSnap.data())
      if (current.status !== "revoked") throw new CasaAccessError("stale-revision")
    }
    const template = templateOf(data.template)
    const stamp = new Date().toISOString()
    const next: CasaMembership = {
      uid: requireWorkerUid(identity.uid),
      branchId: CASA_BRANCH_ID,
      template,
      permissions: ordinaryPermissions(template, Array.isArray(data.permissions) ? data.permissions : []),
      status: "active",
      revision: currentSnap.exists ? Number(currentSnap.get("revision") ?? 0) + 1 : 1,
      grantedBy: requireWorkerUid(data.invitedBy),
      updatedBy: identity.uid,
      createdAt: currentSnap.exists && typeof currentSnap.get("createdAt") === "string" ? String(currentSnap.get("createdAt")) : stamp,
      updatedAt: stamp,
    }
    tx.set(casaDocumentRef("memberships", identity.uid), { fixture: true, purpose: "test", ...next })
    const auditId = createHash("sha256").update(`${identity.uid}:invite:${next.revision}`).digest("hex").slice(0, 40)
    tx.set(casaDocumentRef("auditLogs", auditId), {
      fixture: true,
      purpose: "test",
      kind: "membership",
      actorUid: next.grantedBy,
      targetUid: identity.uid,
      branchId: CASA_BRANCH_ID,
      action: "grant",
      before: [],
      after: next.permissions,
      revision: next.revision,
      at: stamp,
    })
    tx.set(ref, { ...data, status: "used", acceptedBy: identity.uid, usedAt: stamp })
    membership = next
  })
  return membership
}

export { acceptCasaInvitation, createCasaInvitation, revokeCasaInvitation, revokeCasaInvitationDocument }
