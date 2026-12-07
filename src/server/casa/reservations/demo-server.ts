import "server-only"

import { createServer } from "node:http"

import { CasaDataError } from "@/lib/casa/errors"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { assertCasaDataTarget } from "@/lib/casa/target"
import {
  createCasaCombination,
  createCasaTable,
  createCasaZone,
  readCasaOperations,
  saveCasaOperationsSettings,
} from "@/server/casa/operations/service"
import { drillCasaAvailability, drillCasaReservation, drillCasaStatus } from "@/server/casa/reservations/service"

const port = 3099
const host = "127.0.0.1"
const rateIdentity = "casa-demo-loopback"

function demoAllowed() {
  if (process.env.NODE_ENV === "production") return false
  if (process.env.PIU_CASA_PREVIEW !== "on") return false
  if (process.env.PIU_CASA_RESERVATIONS_EMULATOR !== "on") return false
  if (process.env.PIU_FIREBASE_DATA === "on") return false
  try {
    assertCasaDataTarget()
  } catch {
    return false
  }
  return true
}

if (!demoAllowed()) process.exit(1)

function openDay() {
  const window = { opensAt: "12:00", closesAt: "23:00" }
  return { closed: false, service: [window], reservations: [window] }
}

async function seed() {
  const graph = (await readCasaOperations()).graph
  if (!graph.zones.some((item) => item.id === "sala-demo")) {
    await createCasaZone("sala-demo", {
      name: "Sala de prueba",
      description: "Dato ficticio del emulador.",
      sortOrder: 1,
      status: "active",
      onlineReservable: true,
    })
  }
  if (!graph.tables.some((item) => item.id === "mesa-demo-a")) {
    await createCasaTable("mesa-demo-a", {
      zoneId: "sala-demo",
      label: "A",
      seatsMin: 1,
      seatsMax: 4,
      active: true,
      onlineReservable: true,
      combinable: true,
      sortOrder: 1,
      notes: "",
    })
  }
  if (!graph.tables.some((item) => item.id === "mesa-demo-b")) {
    await createCasaTable("mesa-demo-b", {
      zoneId: "sala-demo",
      label: "B",
      seatsMin: 1,
      seatsMax: 4,
      active: true,
      onlineReservable: true,
      combinable: true,
      sortOrder: 2,
      notes: "",
    })
  }
  if (!graph.combinations.some((item) => item.id === "junta-demo")) {
    await createCasaCombination("junta-demo", {
      zoneId: "sala-demo",
      tableIds: ["mesa-demo-a", "mesa-demo-b"],
      label: "A+B",
      active: true,
      onlineReservable: true,
      binding: "temporary",
      notes: "",
    })
  }
  if (!graph.settings) {
    const day = openDay()
    await saveCasaOperationsSettings({
      timeZone: "America/Santiago",
      configured: true,
      availability: "ready",
      week: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
      policies: {
        minLeadMinutes: 0,
        maxLeadDays: 180,
        durationMinutes: 90,
        slotMinutes: 30,
        minParty: 1,
        maxParty: 8,
        toleranceMinutes: 15,
        confirmation: "manual",
      },
      capacity: { operationalCovers: 8, onlineCovers: 8, walkInCovers: 0 },
    })
  }
}

function readBody(request: import("node:http").IncomingMessage) {
  return new Promise<unknown>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    request.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > 4096) {
        reject(new CasaDataError("invalid-document"))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")))
      } catch {
        reject(new CasaDataError("invalid-document"))
      }
    })
    request.on("error", () => reject(new CasaDataError("invalid-document")))
  })
}

function send(response: import("node:http").ServerResponse, status: number, body: unknown, origin: string) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
  })
  response.end(payload)
}

function loopbackOrigin(value: string | undefined) {
  if (!value) return "http://127.0.0.1"
  return /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(value) ? value : ""
}

async function handle(url: string, body: unknown, now: Date) {
  if (casaReservationWritesEnabled()) throw new CasaDataError("conflict", "legacy-disabled")
  if (!body || typeof body !== "object") throw new CasaDataError("invalid-document")
  const record = body as Record<string, unknown>
  if (url === "/availability") {
    const date = typeof record.date === "string" ? record.date : ""
    const partySize = typeof record.partySize === "number" ? record.partySize : 0
    const graph = (await readCasaOperations()).graph
    const zones = graph.zones.filter((item) => item.data.status === "active" && item.data.onlineReservable)
    const slots: { time: string; zoneId: string; zoneName: string }[] = []
    for (const zone of zones) {
      const times = await drillCasaAvailability({ date, partySize, zoneId: zone.id, now, rateKey: rateIdentity })
      for (const time of times) slots.push({ time, zoneId: zone.id, zoneName: zone.data.name })
    }
    return { slots }
  }
  if (url === "/reservations") {
    if (record.termsAccepted !== true) throw new CasaDataError("invalid-document")
    const saved = await drillCasaReservation(
      {
        idempotencyKey: record.idempotencyKey,
        date: record.date,
        time: record.time,
        partySize: record.partySize,
        zoneId: record.zoneId,
        customerName: record.customerName,
        customerPhone: record.customerPhone,
        customerEmail: typeof record.customerEmail === "string" ? record.customerEmail : "",
        notes: "Dato ficticio de la demostración local.",
      },
      now,
      rateIdentity,
    )
    return { publicCode: saved.publicCode, token: saved.token, status: saved.status, repeated: saved.repeated }
  }
  if (url === "/status") {
    const token = typeof record.token === "string" ? record.token : ""
    return drillCasaStatus(token, now, rateIdentity)
  }
  throw new CasaDataError("invalid-document")
}

async function main() {
  await seed()
  const server = createServer(async (request, response) => {
    const origin = loopbackOrigin(request.headers.origin)
    if (!demoAllowed()) {
      send(response, 403, { error: "production-blocked" }, origin || "http://127.0.0.1")
      return
    }
    if (!origin && request.headers.origin) {
      send(response, 403, { error: "production-blocked" }, "http://127.0.0.1")
      return
    }
    if (request.method === "OPTIONS") {
      send(response, 204, {}, origin || "http://127.0.0.1")
      return
    }
    if (request.method !== "POST") {
      send(response, 405, { error: "invalid-document" }, origin || "http://127.0.0.1")
      return
    }
    try {
      const body = await readBody(request)
      const result = await handle(request.url ?? "", body, new Date())
      send(response, 200, result, origin || "http://127.0.0.1")
    } catch (error) {
      const code = error instanceof CasaDataError ? error.code : "invalid-document"
      const reason = error instanceof CasaDataError ? error.reason : ""
      send(response, code === "production-blocked" ? 403 : 409, { error: code, reason }, origin || "http://127.0.0.1")
    }
  })
  server.listen(port, host)
}

void main()
