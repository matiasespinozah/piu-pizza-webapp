import { closedCasaDay, type CasaOperationsGraph } from "@/lib/casa/operations"
import { casaSlotOptions } from "@/lib/casa/reservations"
import { casaPreviewEnabled } from "@/lib/casa/preview"

const stamp = "2026-12-01T12:00:00.000Z"

function casaReservationPreviewEnabled(env: Record<string, string | undefined> = process.env) {
  return casaPreviewEnabled(env) && env.PIU_CASA_RESERVATIONS_FIXTURE === "on" && env.PIU_CASA_RESERVATIONS_EMULATOR !== "on"
}

function casaReservationEmulatorEnabled(env: Record<string, string | undefined> = process.env) {
  return casaPreviewEnabled(env) && env.PIU_CASA_RESERVATIONS_EMULATOR === "on"
}

function previewWindow() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function casaReservationPreviewGraph(): CasaOperationsGraph {
  const day = previewWindow()
  return {
    zones: [
      {
        id: "prueba-zona",
        data: {
          fixture: true,
          purpose: "test",
          name: "Prueba · terraza",
          description: "Dato ficticio.",
          sortOrder: 1,
          status: "active",
          onlineReservable: true,
          createdAt: stamp,
          updatedAt: stamp,
        },
      },
    ],
    tables: [
      {
        id: "prueba-mesa",
        data: {
          fixture: true,
          purpose: "test",
          zoneId: "prueba-zona",
          label: "Prueba 1",
          seatsMin: 1,
          seatsMax: 4,
          active: true,
          onlineReservable: true,
          combinable: false,
          sortOrder: 1,
          notes: "Dato ficticio.",
          createdAt: stamp,
          updatedAt: stamp,
        },
      },
    ],
    combinations: [],
    exceptions: [],
    blocks: [],
    settings: {
      fixture: true,
      purpose: "test",
      timeZone: "America/Santiago",
      configured: true,
      availability: "ready",
      onlineReservations: false,
      week: {
        mon: day,
        tue: day,
        wed: day,
        thu: day,
        fri: day,
        sat: day,
        sun: closedCasaDay(),
      },
      policies: {
        minLeadMinutes: 0,
        maxLeadDays: 30,
        durationMinutes: 60,
        slotMinutes: 30,
        minParty: 1,
        maxParty: 4,
        toleranceMinutes: 15,
        confirmation: "manual",
      },
      capacity: { operationalCovers: 4, onlineCovers: 4, walkInCovers: 0 },
      createdAt: stamp,
      updatedAt: stamp,
    },
  }
}

function casaReservationPreviewSlots(now = new Date("2026-12-01T12:00:00.000Z")) {
  return casaSlotOptions({
    graph: casaReservationPreviewGraph(),
    occupations: [],
    date: "2026-12-01",
    partySize: 2,
    zoneId: "prueba-zona",
    now,
    branchDisabled: true,
    drill: true,
  })
}

export { casaReservationEmulatorEnabled, casaReservationPreviewEnabled, casaReservationPreviewGraph, casaReservationPreviewSlots }
