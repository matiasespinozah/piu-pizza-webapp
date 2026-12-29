import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { isCasaCatalogPhotoUrl } from "@/lib/casa/catalog/photos"
import { readCasaVisitBeacon } from "@/lib/casa/metrics/visit"
import { credentialCookie, tokenCookie } from "@/lib/casa/demo-tracking"
import { casaNotificationAdapters } from "@/server/casa/notifications/adapters"
import { runCasaRemindersJob } from "@/server/casa/notifications/reminders"
import { recordCasaVisit } from "@/server/casa/metrics/visits"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

const restaurantVisitMeter = "@/components/features/metrics/visit-meter"

test("las visitas de Casa no usan el medidor ni la colección de Restaurant", () => {
  const home = text("src/components/casa/casa-home.tsx")
  const carta = text("src/components/casa/casa-carta-main-panel.tsx")
  const live = text("src/components/casa/casa-reservation-live.tsx")
  const metrics = text("src/server/casa/metrics/visits.ts")
  const visitApi = text("src/app/api/casa/visitas/route.ts")
  assert.match(home, /<CasaVisitMeter surface="casa-home" \/>/)
  assert.match(carta, /<CasaVisitMeter surface="casa-carta" \/>/)
  assert.match(live, /<CasaVisitMeter surface="casa-reservas" \/>/)
  for (const source of [home, carta, live, visitApi]) {
    assert.equal(source.includes(restaurantVisitMeter), false, source.slice(0, 40))
  }
  assert.equal(visitApi.includes('recordVisit('), false)
  assert.match(metrics, /branches.*casa-piu.*metricsDays/s)
  assert.equal(metrics.includes('collections.metricsDays'), false)
  assert.equal(readCasaVisitBeacon({ surface: "home", seconds: 5 }), null)
  assert.deepEqual(readCasaVisitBeacon({ surface: "casa-home", seconds: 5 }), { surface: "casa-home", seconds: 5 })
})

test("fotos de Casa viven en casa-products y la demostración usa cookies", () => {
  const rules = text("storage.rules")
  assert.match(rules, /casa-products\/\{productId\}/)
  assert.match(rules, /match \/casa-products\/\{productId\}\/\{file\} \{\n      allow read: if false;/)
  const emulator = "http://127.0.0.1:9199/v0/b/demo/o/casa-products%2Fprod%2Fab.webp?alt=media&token=x"
  assert.equal(isCasaCatalogPhotoUrl(emulator), true)
  assert.equal(isCasaCatalogPhotoUrl("https://firebasestorage.googleapis.com/v0/b/b/o/products%2Fx.webp?alt=media"), false)
  assert.match(text("src/components/casa/casa-reservation-live.tsx"), /\/api\/casa\/demo\//)
  assert.match(text("src/lib/casa/demo-tracking.ts"), new RegExp(credentialCookie))
  assert.match(text("src/lib/casa/demo-tracking.ts"), new RegExp(tokenCookie))
  const proxy = text("src/server/casa/reservations/demo-proxy.ts")
  assert.match(proxy, /credentialCookie/)
  assert.match(proxy, /tokenCookie/)
  assert.match(proxy, /path: "\/"/)
  assert.match(text("src/server/casa/catalog/photos.ts"), /products\.update/)
})

test("recordatorios y adaptadores sin envíos reales", async () => {
  assert.equal(casaNotificationAdapters.every((item) => item.live === false), true)
  const outbox = text("src/server/casa/notifications/outbox.ts")
  const listBody = outbox.match(/async function listCasaNotices\(actor: unknown\)\s*\{[\s\S]*?\n\}/)?.[0] ?? ""
  assert.match(listBody, /listCasaNotices/)
  assert.doesNotMatch(listBody, /sweepCasaReminders/)
  const reminders = text("src/app/api/casa/reminders/route.ts")
  assert.match(reminders, /authorizeNoticeCron/)
  assert.match(reminders, /PIU_CASA_NOTICES_CRON_SECRET/)
  assert.match(reminders, /casaAdminEnabled/)
  assert.match(text("src/app/admin/casa/reservations/mail/route.ts"), /casaAdminEnabled/)
  assert.equal(reminders.includes("x-piu-casa-job"), false)
  if (process.env.FIRESTORE_EMULATOR_HOST && process.env.GCLOUD_PROJECT === "demo-piu-pizza") {
    await resetCasaBranch()
    const sent = await runCasaRemindersJob(new Date("2032-06-01T12:00:00.000Z"))
    assert.equal(Array.isArray(sent), true)
    await recordCasaVisit({ surface: "casa-carta", seconds: 3 })
    const day = await getDb().collection("branches").doc("casa-piu").collection("metricsDays").limit(1).get()
    assert.equal(day.empty, false)
    const casaDoc = day.docs[0]
    assert.match(casaDoc.ref.path, /^branches\/casa-piu\/metricsDays\//)
  }
})