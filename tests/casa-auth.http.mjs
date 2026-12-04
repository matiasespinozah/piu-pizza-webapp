import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"

import { getAuth } from "firebase-admin/auth"

import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.equal(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")

const password = "clave-ficticia-1"
const port = 3021
const origin = `http://127.0.0.1:${port}`
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST

const people = [
  ["casaOwner01", "owner.casa@example.test", "superadmin"],
  ["restAdmin01", "admin.rest@example.test", "admin"],
  ["restMesero1", "mesero.rest@example.test", "mesero"],
  ["casaAdmin01", "admin.casa@example.test", null],
  ["casaReserv1", "reservas.casa@example.test", null],
  ["casaCarta01", "carta.casa@example.test", null],
  ["casaLectura", "lectura.casa@example.test", null],
  ["bothAdmin01", "ambos.casa@example.test", "admin"],
  ["nadieCasa01", "nadie.casa@example.test", null],
  ["suspendCasa", "suspend.casa@example.test", null],
  ["revocadaCas", "revocada.casa@example.test", null],
]

function casaHeaders(cookie = "") {
  return {
    origin,
    host: `127.0.0.1:${port}`,
    "content-type": "application/json",
    "x-piu-casa-requested-with": "casa-session",
    ...(cookie ? { cookie } : {}),
  }
}

function restaurantHeaders(cookie = "") {
  return {
    origin,
    host: `127.0.0.1:${port}`,
    "content-type": "application/json",
    "x-piu-requested-with": "admin-login",
    ...(cookie ? { cookie } : {}),
  }
}

function cookieFrom(response, name) {
  const header = response.headers.get("set-cookie") ?? ""
  const match = header.match(new RegExp(`${name}=([^;]+)`))
  return match ? `${name}=${match[1]}` : ""
}

async function signIn(email) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const body = await response.json()
  assert.equal(response.ok, true, JSON.stringify(body))
  return body.idToken
}

async function casaSession(email) {
  const idToken = await signIn(email)
  const response = await fetch(`${origin}/admin/casa/session`, {
    method: "POST",
    headers: casaHeaders(),
    body: JSON.stringify({ idToken, uid: "falso", role: "superadmin" }),
  })
  const body = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  const cookie = cookieFrom(response, "piu_casa_session")
  assert.equal(cookie.startsWith("piu_casa_session="), true)
  return { cookie, body, idToken }
}

async function restaurantSession(email) {
  const idToken = await signIn(email)
  const response = await fetch(`${origin}/admin/session`, {
    method: "POST",
    headers: restaurantHeaders(),
    body: JSON.stringify({ idToken }),
  })
  const body = await response.json()
  return { status: response.status, cookie: cookieFrom(response, "piu_session"), body }
}

async function access(cookie, permission) {
  const response = await fetch(`${origin}/admin/casa/access?permission=${permission}&branch=restaurant`, { headers: casaHeaders(cookie) })
  return response.status
}

test("las sesiones del emulador separan Restaurant y Casa", async () => {
  await resetCasaBranch()
  const auth = getAuth(getAdminApp())
  for (const [uid, email, role] of people) {
    try {
      await auth.deleteUser(uid)
    } catch {
      // La cuenta ficticia todavía no existe.
    }
    await auth.createUser({ uid, email, password, emailVerified: true })
    if (role) await auth.setCustomUserClaims(uid, { role })
  }
  await auth.updateUser("suspendCasa", { disabled: true })

  const child = spawn(process.execPath, ["./node_modules/next/dist/bin/next", "dev", "-p", String(port), "--hostname", "127.0.0.1"], {
    env: { ...process.env, PIU_CASA_SIMULATED_IDENTITY: "", PIU_FIREBASE_DATA: "" },
    stdio: ["ignore", "pipe", "pipe"],
  })
  let log = ""
  child.stdout.on("data", (chunk) => {
    log = `${log}${chunk}`.slice(-4000)
  })
  child.stderr.on("data", (chunk) => {
    log = `${log}${chunk}`.slice(-4000)
  })
  try {
    let ready = false
    for (let attempt = 0; attempt < 90; attempt += 1) {
      try {
        const probe = await fetch(`${origin}/admin/casa/access`)
        if (probe.status === 401 || probe.status === 404) {
          ready = true
          break
        }
        log = `${log}\nprobe ${probe.status}`.slice(-4000)
      } catch (error) {
        log = `${log}\n${error instanceof Error ? error.message : "sin respuesta"}`.slice(-4000)
      }
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
    assert.equal(ready, true, log)

    const owner = await casaSession("owner.casa@example.test")
    assert.equal(owner.body.owner, true)
    assert.equal(owner.body.casa, true)
    assert.equal(await access(owner.cookie, "staff.permissions"), 200)
    assert.equal(await access("", "reservations.read"), 401)

    const untrusted = await fetch(`${origin}/admin/casa/session`, {
      method: "POST",
      headers: { origin, host: `127.0.0.1:${port}`, "content-type": "application/json" },
      body: JSON.stringify({ idToken: owner.idToken }),
    })
    assert.equal(untrusted.status, 403)

    const forged = await fetch(`${origin}/admin/casa/session`, {
      method: "POST",
      headers: casaHeaders(),
      body: JSON.stringify({ idToken: `${owner.idToken}x` }),
    })
    assert.equal(forged.status, 401)

    async function grant(uid, template, permissions = []) {
      const response = await fetch(`${origin}/admin/casa/memberships`, {
        method: "POST",
        headers: casaHeaders(owner.cookie),
        body: JSON.stringify({ action: "grant", uid, template, permissions }),
      })
      const body = await response.json()
      assert.equal(response.status, 200, JSON.stringify(body))
      return body.revision
    }

    await grant("casaAdmin01", "administrador")
    await grant("casaReserv1", "reservas")
    await grant("casaCarta01", "carta")
    await grant("casaLectura", "lectura")
    await grant("bothAdmin01", "administrador")
    const revokedRevision = await grant("revocadaCas", "carta")

    const casaAdmin = await casaSession("admin.casa@example.test")
    assert.equal(casaAdmin.body.restaurant, false)
    assert.equal(await access(casaAdmin.cookie, "catalog.publish"), 200)
    assert.equal(await access(casaAdmin.cookie, "staff.permissions"), 403)
    const selfGrant = await fetch(`${origin}/admin/casa/memberships`, {
      method: "POST",
      headers: casaHeaders(casaAdmin.cookie),
      body: JSON.stringify({ action: "grant", uid: "casaAdmin01", template: "administrador", permissions: ["staff.permissions"] }),
    })
    assert.equal(selfGrant.status, 403)

    const reservas = await casaSession("reservas.casa@example.test")
    assert.equal(await access(reservas.cookie, "reservations.confirm"), 200)
    assert.equal(await access(reservas.cookie, "products.price"), 403)
    const carta = await casaSession("carta.casa@example.test")
    assert.equal(await access(carta.cookie, "products.price"), 200)
    assert.equal(await access(carta.cookie, "reservations.confirm"), 403)
    const lectura = await casaSession("lectura.casa@example.test")
    assert.equal(await access(lectura.cookie, "reservations.read"), 200)
    assert.equal(await access(lectura.cookie, "reservations.confirm"), 403)
    const both = await casaSession("ambos.casa@example.test")
    assert.equal(both.body.restaurant, true)
    assert.equal(both.body.casa, true)
    const bothRestaurant = await restaurantSession("ambos.casa@example.test")
    assert.equal(bothRestaurant.status, 200)
    const bothRead = await fetch(`${origin}/api/admin/reservations`, { headers: { cookie: bothRestaurant.cookie } })
    assert.equal(bothRead.status, 200)
    assert.equal(await access(both.cookie, "products.price"), 200)
    const exclusiveRestaurant = await restaurantSession("admin.casa@example.test")
    assert.equal(exclusiveRestaurant.status, 403)
    assert.equal(exclusiveRestaurant.cookie, "")
    const nobody = await casaSession("nadie.casa@example.test")
    assert.equal(nobody.body.casa, false)
    assert.equal(await access(nobody.cookie, "reservations.read"), 403)

    const suspended = await fetch(`${origin}/admin/casa/session`, {
      method: "POST",
      headers: casaHeaders(),
      body: JSON.stringify({ idToken: "no-es-un-token" }),
    })
    assert.equal(suspended.status, 401)
    const disabledSignIn = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "suspend.casa@example.test", password, returnSecureToken: true }),
    })
    assert.equal(disabledSignIn.ok, false)

    const restaurantOnly = await restaurantSession("admin.rest@example.test")
    assert.equal(restaurantOnly.status, 200)
    assert.equal(restaurantOnly.cookie.startsWith("piu_session="), true)
    const casaWithRestaurantCookie = await fetch(`${origin}/admin/casa/access?permission=reservations.read`, {
      headers: casaHeaders(restaurantOnly.cookie),
    })
    assert.equal(casaWithRestaurantCookie.status, 401)
    const restaurantRead = await fetch(`${origin}/api/admin/reservations`, { headers: { cookie: restaurantOnly.cookie } })
    assert.equal(restaurantRead.status, 200)
    const casaAgainstRestaurant = await fetch(`${origin}/api/admin/reservations`, { headers: { cookie: casaAdmin.cookie } })
    assert.equal(casaAgainstRestaurant.status, 401)
    const casaAdminPanel = await fetch(`${origin}/admin`, { redirect: "manual", headers: { cookie: casaAdmin.cookie } })
    assert.equal(casaAdminPanel.status, 307)
    assert.match(casaAdminPanel.headers.get("location") ?? "", /\/admin\/login/)
    const anonymousPanel = await fetch(`${origin}/admin`, { redirect: "manual" })
    assert.equal(anonymousPanel.status, 307)

    const mesero = await restaurantSession("mesero.rest@example.test")
    assert.equal(mesero.status, 200)
    const meseroReservations = await fetch(`${origin}/api/admin/reservations`, { headers: { cookie: mesero.cookie } })
    assert.equal(meseroReservations.status, 403)
    const meseroBoard = await fetch(`${origin}/api/admin/service/reservations`, { headers: { cookie: mesero.cookie } })
    assert.equal(meseroBoard.status, 200)
    const adminBoard = await fetch(`${origin}/api/admin/service/reservations`, { headers: { cookie: restaurantOnly.cookie } })
    assert.equal(adminBoard.status, 403)
    const cartaWrite = await fetch(`${origin}/api/admin/catalog`, {
      method: "POST",
      headers: restaurantHeaders(casaAdmin.cookie),
      body: JSON.stringify({ action: "save-product", product: {} }),
    })
    assert.equal(cartaWrite.status, 401)
    const meseroCatalog = await fetch(`${origin}/api/admin/catalog`, {
      method: "POST",
      headers: restaurantHeaders(mesero.cookie),
      body: JSON.stringify({ action: "save-product", product: {} }),
    })
    assert.equal(meseroCatalog.status, 403)
    const staffInvite = await fetch(`${origin}/api/admin/staff`, {
      method: "POST",
      headers: restaurantHeaders(restaurantOnly.cookie),
      body: JSON.stringify({ email: "nuevo.rest@example.test", role: "mesero" }),
    })
    assert.equal(staffInvite.status, 403)

    const stamp = new Date().toISOString()
    await getDb().collection("branches").doc("casa-piu").collection("products").doc("precio-demo").set({
      fixture: true,
      purpose: "test",
      categoryId: "categoria-demo",
      name: "Precio de prueba",
      description: "Ficticio",
      priceClp: 1000,
      imageUrl: null,
      active: true,
      availability: "available",
      isFeatured: false,
      isVisible: true,
      sortOrder: 1,
      createdAt: stamp,
      updatedAt: stamp,
    })
    const priced = await fetch(`${origin}/admin/casa/catalog/price`, {
      method: "POST",
      headers: casaHeaders(carta.cookie),
      body: JSON.stringify({ productId: "precio-demo", priceClp: 2500, uid: "casaOwner01" }),
    })
    assert.equal(priced.status, 200)
    assert.equal((await getDb().collection("branches").doc("casa-piu").collection("products").doc("precio-demo").get()).get("priceClp"), 2500)
    const deniedPrice = await fetch(`${origin}/admin/casa/catalog/price`, {
      method: "POST",
      headers: casaHeaders(reservas.cookie),
      body: JSON.stringify({ productId: "precio-demo", priceClp: 1 }),
    })
    assert.equal(deniedPrice.status, 403)
    assert.equal((await getDb().collection("branches").doc("casa-piu").collection("products").doc("precio-demo").get()).get("priceClp"), 2500)

    const revoke = await fetch(`${origin}/admin/casa/memberships`, {
      method: "POST",
      headers: casaHeaders(owner.cookie),
      body: JSON.stringify({ action: "revoke", uid: "revocadaCas", expectedRevision: revokedRevision }),
    })
    assert.equal(revoke.status, 200)
    const revokedSession = await casaSession("revocada.casa@example.test")
    assert.equal(await access(revokedSession.cookie, "products.price"), 403)
    const afterRevoke = await fetch(`${origin}/admin/casa/catalog/price`, {
      method: "POST",
      headers: casaHeaders(revokedSession.cookie),
      body: JSON.stringify({ productId: "precio-demo", priceClp: 9 }),
    })
    assert.notEqual(afterRevoke.status, 200)
    assert.equal((await getDb().collection("branches").doc("casa-piu").collection("products").doc("precio-demo").get()).get("priceClp"), 2500)
    const claims = (await auth.getUser("revocadaCas")).customClaims ?? {}
    assert.equal(claims.role, undefined)
    const bothClaims = (await auth.getUser("bothAdmin01")).customClaims ?? {}
    assert.equal(bothClaims.role, "admin")

    const invited = await fetch(`${origin}/admin/casa/invitations`, {
      method: "POST",
      headers: casaHeaders(owner.cookie),
      body: JSON.stringify({ email: "invitada.casa@example.test", template: "personalizado", permissions: ["staff.suspend"] }),
    })
    assert.equal(invited.status, 403)
    await auth.createUser({ uid: "invitadaCas", email: "invitada.casa@example.test", password, emailVerified: true })
    const beforeInviteClaims = (await auth.getUser("bothAdmin01")).customClaims
    const invite = await fetch(`${origin}/admin/casa/invitations`, {
      method: "POST",
      headers: casaHeaders(owner.cookie),
      body: JSON.stringify({ email: "invitada.casa@example.test", template: "lectura" }),
    })
    const inviteBody = await invite.json()
    assert.equal(invite.status, 200)
    assert.match(inviteBody.token, /^[a-f0-9]{64}$/)
    const invitee = await casaSession("invitada.casa@example.test")
    const accepted = await fetch(`${origin}/admin/casa/invitations/accept`, {
      method: "POST",
      headers: casaHeaders(invitee.cookie),
      body: JSON.stringify({ token: inviteBody.token, uid: "casaOwner01", role: "superadmin" }),
    })
    assert.equal(accepted.status, 200)
    const reused = await fetch(`${origin}/admin/casa/invitations/accept`, {
      method: "POST",
      headers: casaHeaders(invitee.cookie),
      body: JSON.stringify({ token: inviteBody.token }),
    })
    assert.equal(reused.status, 403)
    const wrong = await casaSession("nadie.casa@example.test")
    const otherInvite = await fetch(`${origin}/admin/casa/invitations`, {
      method: "POST",
      headers: casaHeaders(owner.cookie),
      body: JSON.stringify({ email: "nadie.casa@example.test", template: "mesero" }),
    })
    const otherBody = await otherInvite.json()
    const stolen = await fetch(`${origin}/admin/casa/invitations/accept`, {
      method: "POST",
      headers: casaHeaders(invitee.cookie),
      body: JSON.stringify({ token: otherBody.token }),
    })
    assert.equal(stolen.status, 403)
    const rightful = await fetch(`${origin}/admin/casa/invitations/accept`, {
      method: "POST",
      headers: casaHeaders(wrong.cookie),
      body: JSON.stringify({ token: otherBody.token }),
    })
    assert.equal(rightful.status, 200)
    assert.deepEqual((await auth.getUser("bothAdmin01")).customClaims, beforeInviteClaims)
    const stored = await getDb().collection("branches").doc("casa-piu").collection("invitations").limit(5).get()
    assert.equal(JSON.stringify(stored.docs.map((item) => item.data())).includes(inviteBody.token), false)
    assert.equal(stored.docs.some((item) => item.id === createHash("sha256").update(inviteBody.token).digest("hex").slice(0, 40)), true)

    const logout = await fetch(`${origin}/admin/casa/session`, { method: "DELETE", headers: casaHeaders(`${owner.cookie}; ${restaurantOnly.cookie}`) })
    assert.equal(logout.status, 200)
    assert.match(logout.headers.get("set-cookie") ?? "", /piu_casa_session=/)
    assert.equal((logout.headers.get("set-cookie") ?? "").includes("piu_session="), false)
    assert.equal(await access("", "staff.read"), 401)
    const restaurantStill = await fetch(`${origin}/api/admin/reservations`, { headers: { cookie: restaurantOnly.cookie } })
    assert.equal(restaurantStill.status, 200)
  } finally {
    child.kill()
  }
})
