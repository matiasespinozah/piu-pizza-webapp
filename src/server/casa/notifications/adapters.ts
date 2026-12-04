import "server-only"

import { simulatedCasaTransport, type CasaTransport } from "@/server/casa/notifications/transport"

type CasaNotificationChannel = "email" | "whatsapp"

type CasaNotificationAdapter = {
  id: string
  channel: CasaNotificationChannel
  /** Envíos reales desactivados en este hito. */
  live: false
  describe: string
}

const casaNotificationAdapters: readonly CasaNotificationAdapter[] = [
  { id: "smtp", channel: "email", live: false, describe: "Correo transaccional (pendiente de credenciales)." },
  { id: "whatsapp-cloud", channel: "whatsapp", live: false, describe: "WhatsApp Business Cloud (pendiente de activación)." },
]

function resolveCasaTransport(channel: CasaNotificationChannel): CasaTransport {
  void channel
  return simulatedCasaTransport()
}

export { casaNotificationAdapters, resolveCasaTransport }
export type { CasaNotificationAdapter, CasaNotificationChannel }