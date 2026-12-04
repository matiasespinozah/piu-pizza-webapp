import "server-only"

import { CasaAccessError } from "@/lib/casa/access"
import { CasaDataError } from "@/lib/casa/errors"
import { casaTemplates, type CasaTemplate } from "@/lib/casa/permissions"
import { casaVenueLabels } from "@/lib/casa/venues"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { isVerifiedCasaIdentity } from "@/lib/casa/verified"
import {
  grantCasaMembership,
  requireCasaPermission,
  restoreCasaMembership,
  revokeCasaMembership,
  suspendCasaMembership,
  updateCasaMembership,
} from "@/server/casa/authorization/service"
import { acceptCasaInvitation, createCasaInvitation, revokeCasaInvitationDocument } from "@/server/casa/authorization/invitations"
import { getAuth } from "firebase-admin/auth"

import { liveStaffSession } from "@/server/auth/live-session"
import { getAdminApp } from "@/server/firebase/admin"
import { assertFirebaseDataEnabled } from "@/server/firebase/guard"
import { getDb } from "@/server/firebase/firestore"

async function restaurantRoleOf(uid: string) {
  const session = await liveStaffSession({ uid })
  return session?.role ?? null
}

function templateOf(value: unknown): CasaTemplate {
  if (typeof value !== "string" || !(casaTemplates as readonly string[]).includes(value)) throw new CasaAccessError("invalid-identity")
  return value as CasaTemplate
}

function permissionsOf(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === "string")
}

function revisionOf(value: unknown) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new CasaDataError("invalid-document")
  return value
}

async function readCasaStaffBoard(actor: unknown) {
  if (!isVerifiedCasaIdentity(actor)) throw new CasaAccessError("invalid-identity")
  await requireCasaPermission(actor, "staff.read")
  assertCasaDataTarget()
  const root = getDb().collection("branches").doc("casa-piu")
  const [members, invitations, audit] = await Promise.all([
    root.collection("memberships").limit(40).get(),
    root.collection("invitations").limit(40).get(),
    root.collection("auditLogs").orderBy("at", "desc").limit(40).get(),
  ])
  const [viewerRole, memberCards] = await Promise.all([
    restaurantRoleOf(actor.uid),
    Promise.all(
      members.docs.map(async (item) => {
        const data = item.data()
        const account = await getAuth(getAdminApp())
          .getUser(item.id)
          .catch(() => null)
        return {
          uid: item.id,
          name: account?.displayName?.trim() || "",
          email: account?.email ?? "",
          emailVerified: account?.emailVerified === true,
          template: String(data.template ?? ""),
          status: String(data.status ?? ""),
          revision: typeof data.revision === "number" ? data.revision : 0,
          permissions: Array.isArray(data.permissions) ? data.permissions.filter((entry): entry is string => typeof entry === "string") : [],
          labels: casaVenueLabels({ casa: true, restaurantRole: await restaurantRoleOf(item.id) }),
        }
      }),
    ),
  ])
  return {
    viewer: {
      uid: actor.uid,
      email: actor.email,
      labels: casaVenueLabels({ casa: true, restaurantRole: viewerRole }),
    },
    members: memberCards,
    invitations: invitations.docs.map((item) => {
      const data = item.data()
      const usedAt = typeof data.usedAt === "string" ? data.usedAt : undefined
      return {
        id: item.id,
        email: String(data.email ?? ""),
        template: String(data.template ?? ""),
        status: String(data.status ?? ""),
        expiresAt: String(data.expiresAt ?? ""),
        usedAt,
      }
    }),
    audit: audit.docs.map((item) => {
      const data = item.data()
      return {
        id: item.id,
        action: String(data.action ?? ""),
        targetUid: String(data.targetUid ?? ""),
        at: String(data.at ?? ""),
      }
    }),
  }
}

async function runCasaStaff(actor: unknown, body: Record<string, unknown>) {
  if (!isVerifiedCasaIdentity(actor)) throw new CasaAccessError("invalid-identity")
  const action = typeof body.action === "string" ? body.action : ""
  if (action === "accept") {
    if (typeof body.token !== "string") throw new CasaDataError("invalid-document")
    const membership = await acceptCasaInvitation(actor, body.token)
    return { template: membership.template, status: membership.status }
  }
  await requireCasaPermission(actor, "staff.read")
  if (action === "invite") {
    const created = await createCasaInvitation(actor, {
      email: typeof body.email === "string" ? body.email : "",
      template: templateOf(body.template),
      permissions: permissionsOf(body.permissions),
    })
    return { email: created.email, expiresAt: created.expiresAt, token: created.token, mailed: false }
  }
  if (action === "revoke-invite") {
    if (typeof body.id !== "string") throw new CasaDataError("invalid-document")
    await revokeCasaInvitationDocument(actor, body.id)
    return { ok: true }
  }
  if (typeof body.uid !== "string") throw new CasaDataError("invalid-document")
  if (action === "grant") {
    const saved = await grantCasaMembership(actor, { uid: body.uid, template: templateOf(body.template), permissions: permissionsOf(body.permissions) })
    return { revision: saved.revision, status: saved.status }
  }
  if (action === "permissions") {
    const saved = await updateCasaMembership(actor, {
      uid: body.uid,
      template: templateOf(body.template),
      permissions: permissionsOf(body.permissions),
      expectedRevision: revisionOf(body.expectedRevision),
    })
    return { revision: saved.revision, status: saved.status }
  }
  const expectedRevision = revisionOf(body.expectedRevision)
  if (action === "suspend") return suspendCasaMembership(actor, body.uid, expectedRevision)
  if (action === "restore") return restoreCasaMembership(actor, body.uid, expectedRevision)
  if (action === "revoke") return revokeCasaMembership(actor, body.uid, expectedRevision)
  throw new CasaAccessError("unknown-permission")
}

export { readCasaStaffBoard, runCasaStaff }
