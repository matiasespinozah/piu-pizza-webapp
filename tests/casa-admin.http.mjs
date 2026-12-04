import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"

import { getAuth } from "firebase-admin/auth"

import { getAdminApp } from "@/server/firebase/admin"
import { resetCasaBranch } from "@/server/casa/testing/reset"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.equal(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")

const password = "clave-ficticia-1"
const port = 3023
const origin = `http://127.0.0.1:${port}`
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST

function casaHeaders(cookie = "") {
  return {
    origin,
    host: `127.0.0.1:${port}`,
    "content-type": "application/json",
    "x-piu-casa-requested-with": "casa-session",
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
  return { status: response.status, body, cookie: cookieFrom(response, "piu_casa_session"), idToken }
}

async function page(path, cookie = "") {
  return fetch(`${origin}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" })
}

test("el panel de Casa abre según la membresía y no según la sesión de Restaurant", async () => {
  await resetCasaBranch()
  const auth = getAuth(getAdminApp())
  const people = [
    ["panelOwner1", "panel.owner@example.test", "superadmin"],
    ["panelCasaAd", "panel.casa@example.test", null],
    ["panelRestAd", "panel.rest@example.test", "admin"],
    ["panelAmbos1", "panel.ambos@example.test", "admin"],
    ["panelNadie1", "panel.nadie@example.test", null],
    ["panelCarta1", "panel.carta@example.test", null],
  ]
  for (const [uid, email, role] of people) {
    try {
      await auth.deleteUser(uid)
    } catch {
      // La cuenta ficticia todavía no existe.
    }
    await auth.createUser({ uid, email, password, emailVerified: true })
    if (role) await auth.setCustomUserClaims(uid, { role })
  }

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
        const probe = await page("/casa-admin/login")
        if (probe.status === 200 || probe.status === 404) {
          ready = true
          break
        }
      } catch (error) {
        log = `${log}\n${error instanceof Error ? error.message : "sin respuesta"}`.slice(-4000)
      }
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
    assert.equal(ready, true, log)

    const anonymous = await page("/casa-admin")
    assert.equal(anonymous.status, 307)
    assert.match(anonymous.headers.get("location") ?? "", /\/casa-admin\/login$/)

    const owner = await casaSession("panel.owner@example.test")
    assert.equal(owner.body.casa, true)
    const ownerHome = await page("/casa-admin", owner.cookie)
    assert.equal(ownerHome.status, 200)
    const ownerHtml = await ownerHome.text()
    assert.match(ownerHtml, /Personal/)
    assert.match(ownerHtml, /Medicion de pruebas/)
    assert.equal((await page("/casa-admin/personal", owner.cookie)).status, 200)

    async function grant(uid, template) {
      const response = await fetch(`${origin}/admin/casa/memberships`, {
        method: "POST",
        headers: casaHeaders(owner.cookie),
        body: JSON.stringify({ action: "grant", uid, template }),
      })
      assert.equal(response.status, 200)
    }
    await grant("panelCasaAd", "administrador")
    await grant("panelAmbos1", "administrador")
    await grant("panelCarta1", "carta")

    const casaOnly = await casaSession("panel.casa@example.test")
    assert.equal(casaOnly.body.casa, true)
    assert.equal(casaOnly.body.restaurant, false)
    const casaHome = await page("/casa-admin", casaOnly.cookie)
    assert.equal(casaHome.status, 307)
    assert.match(casaHome.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)
    const casaPersonal = await page("/casa-admin/personal", casaOnly.cookie)
    assert.equal(casaPersonal.status, 307)
    assert.match(casaPersonal.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)
    const restaurantFromCasa = await fetch(`${origin}/admin/session`, {
      method: "POST",
      headers: {
        origin,
        host: `127.0.0.1:${port}`,
        "content-type": "application/json",
        "x-piu-requested-with": "admin-login",
      },
      body: JSON.stringify({ idToken: casaOnly.idToken }),
    })
    assert.equal(restaurantFromCasa.status, 403)
    assert.equal(cookieFrom(restaurantFromCasa, "piu_session"), "")

    const restaurantOnly = await casaSession("panel.rest@example.test")
    assert.equal(restaurantOnly.body.casa, false)
    const denied = await page("/casa-admin", restaurantOnly.cookie)
    assert.equal(denied.status, 307)
    assert.match(denied.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)
    const restaurantLogin = await fetch(`${origin}/admin/session`, {
      method: "POST",
      headers: {
        origin,
        host: `127.0.0.1:${port}`,
        "content-type": "application/json",
        "x-piu-requested-with": "admin-login",
      },
      body: JSON.stringify({ idToken: await signIn("panel.rest@example.test") }),
    })
    assert.equal(restaurantLogin.status, 200)
    const restaurantCookie = cookieFrom(restaurantLogin, "piu_session")
    const restaurantPanel = await fetch(`${origin}/api/admin/reservations`, { headers: { cookie: restaurantCookie } })
    assert.equal(restaurantPanel.status, 200)
    const casaWithRestaurantCookie = await page("/casa-admin", restaurantCookie)
    assert.equal(casaWithRestaurantCookie.status, 307)
    assert.match(casaWithRestaurantCookie.headers.get("location") ?? "", /\/casa-admin\/login$/)

    const carta = await casaSession("panel.carta@example.test")
    const cartaHome = await page("/casa-admin/carta", carta.cookie)
    assert.equal(cartaHome.status, 307)
    assert.match(cartaHome.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)
    const cartaReservas = await page("/casa-admin/reservas", carta.cookie)
    assert.equal(cartaReservas.status, 307)
    assert.match(cartaReservas.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)

    const both = await casaSession("panel.ambos@example.test")
    const bothClosed = await page("/casa-admin", both.cookie)
    assert.equal(bothClosed.status, 307)
    assert.match(bothClosed.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)
    const bothRestaurant = await fetch(`${origin}/admin/session`, {
      method: "POST",
      headers: {
        origin,
        host: `127.0.0.1:${port}`,
        "content-type": "application/json",
        "x-piu-requested-with": "admin-login",
      },
      body: JSON.stringify({ idToken: both.idToken }),
    })
    const bothHtml = await page("/casa-admin", `${both.cookie}; ${cookieFrom(bothRestaurant, "piu_session")}`)
    assert.equal(bothHtml.status, 307)
    assert.match(bothHtml.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)

    const nobody = await casaSession("panel.nadie@example.test")
    assert.equal(nobody.body.casa, false)
    const nobodyPage = await page("/casa-admin", nobody.cookie)
    assert.equal(nobodyPage.status, 307)
    assert.match(nobodyPage.headers.get("location") ?? "", /\/casa-admin\/sin-acceso$/)
  } finally {
    child.kill()
  }
})
