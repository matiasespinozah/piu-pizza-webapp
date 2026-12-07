import "server-only"

import { simulatedCasaTransport, type CasaTransport } from "@/server/casa/notifications/transport"

type CasaNotificationChannel = "email"

type CasaNotificationAdapter = {
  id: string
  channel: CasaNotificationChannel
  /** Envíos reales desactivados en este hito. */
  live: false
  describe: string
}

const casaNotificationAdapters: readonly CasaNotificationAdapter[] = [
  { id: "resend", channel: "email", live: false, describe: "Correo transaccional Casa PIÙ vía Resend (interruptor PIU_CASA_RESERVATION_EMAILS)." },
]

/** Solo pruebas locales: el envío real pasa por `src/server/casa/notifications/mail.ts`. */
function resolveCasaTransport(): CasaTransport {
  return simulatedCasaTransport()
}

export { casaNotificationAdapters, resolveCasaTransport }
export type { CasaNotificationAdapter, CasaNotificationChannel }