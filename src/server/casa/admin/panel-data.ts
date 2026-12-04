import "server-only"

import { cache } from "react"

import { readCasaDesk } from "@/server/casa/admin/desk"

const loadCasaDeskPage = cache(async (actor: unknown, view: string, cursor: string | null = null) => {
  return readCasaDesk(actor, view, cursor)
})

async function loadCasaHomeDesk(actor: unknown) {
  return loadCasaDeskPage(actor, "home")
}

async function loadCasaReservationsDesk(actor: unknown, cursor: string | null = null) {
  return loadCasaDeskPage(actor, "reservations", cursor)
}

async function loadCasaFloorDesk(actor: unknown) {
  return loadCasaDeskPage(actor, "floor")
}

export { loadCasaFloorDesk, loadCasaHomeDesk, loadCasaReservationsDesk }