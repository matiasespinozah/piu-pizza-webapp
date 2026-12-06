import "server-only"

import { createHash } from "node:crypto"

type CasaTransport = (message: {
  to: string
  subject: string
  text: string
  html?: string | null
  idempotencyKey: string
}) => Promise<{ id: string }>

function jobId(parts: string) {
  return createHash("sha256").update(parts).digest("hex").slice(0, 40)
}

function simulatedCasaTransport(): CasaTransport {
  return async (message) => ({ id: `simulado:${jobId(message.idempotencyKey)}` })
}

export { simulatedCasaTransport }
export type { CasaTransport }