import { z } from "zod"

import { normalizeReservationEmail } from "@/lib/reservations/email"
import { ReservationError } from "@/lib/reservations/errors"
import { validateContact } from "@/lib/reservations/validation"
import type { ReservationZone } from "@/lib/reservations/types"

const publicRequestSchema = z
  .object({
    idempotencyKey: z.string().uuid(),
    date: z.string(),
    preferredTime: z.string(),
    partySize: z.number().int(),
    preferredZone: z.enum(["salon", "terrace"]),
    customerName: z.string(),
    customerPhone: z.string(),
    customerEmail: z.string(),
    marketingOptIn: z.boolean().optional(),
    termsAccepted: z.literal(true, { message: "Debes aceptar las condiciones de reserva y declarar conocer la política de privacidad." }),
    notes: z.string().optional(),
  })
  .strict()

type PublicReservationInput = {
  idempotencyKey: string
  date: string
  preferredTime: string
  partySize: number
  preferredZone: ReservationZone
  customerName: string
  customerPhone: string
  customerEmail: string
  marketingOptIn: boolean
  termsAccepted: true
  notes: string
}

const maxPayloadChars = 4000

function readPublicBody(raw: string, now = new Date(), rules?: Parameters<typeof validateContact>[2]): PublicReservationInput {
  if (raw.length > maxPayloadChars) {
    throw new ReservationError(400, "invalid", "La solicitud es demasiado grande.")
  }

  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    throw new ReservationError(400, "invalid", "No pudimos leer la solicitud.")
  }

  const parsed = publicRequestSchema.safeParse(json)
  if (!parsed.success) {
    throw new ReservationError(400, "invalid", "Revisa los datos de la solicitud. No se aceptan confirmaciones ni mesas.")
  }

  const draft = {
    date: parsed.data.date,
    partySize: parsed.data.partySize,
    zone: parsed.data.preferredZone,
    preferredTime: parsed.data.preferredTime,
    customerName: parsed.data.customerName,
    customerPhone: parsed.data.customerPhone,
    customerEmail: parsed.data.customerEmail,
    marketingOptIn: parsed.data.marketingOptIn === true,
    termsAccepted: parsed.data.termsAccepted,
    notes: parsed.data.notes ?? "",
  }
  const errors = validateContact(draft, now, rules)
  const message = Object.values(errors)[0]
  if (message) throw new ReservationError(422, "invalid", message)

  const email = normalizeReservationEmail(draft.customerEmail)
  if ("error" in email) throw new ReservationError(422, "invalid", email.error)

  return {
    idempotencyKey: parsed.data.idempotencyKey,
    date: draft.date,
    preferredTime: draft.preferredTime,
    partySize: draft.partySize,
    preferredZone: parsed.data.preferredZone,
    customerName: draft.customerName.trim(),
    customerPhone: draft.customerPhone,
    customerEmail: email.email,
    marketingOptIn: draft.marketingOptIn,
    termsAccepted: parsed.data.termsAccepted,
    notes: draft.notes.trim(),
  }
}

export { maxPayloadChars, readPublicBody }
export type { PublicReservationInput }
