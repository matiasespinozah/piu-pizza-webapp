import type { CasaReservationMailKind } from "@/lib/casa/mail/render"
import type { CasaMessageKind } from "@/lib/casa/messages"
import type { ReservationStatus } from "@/lib/reservations/types"

type CasaMailLinks = {
  origin: string
  siteUrl: string
  logoUrl: string
  trackingUrl: string
}

type CasaMailStatus = "queued" | "sending" | "sent" | "skipped" | "failed" | "requires_review"

type CasaMailJob = {
  kind: CasaMessageKind
  reservationId: string | null
  revision: number | null
  status: CasaMailStatus
  attempts: number
  reason: string | null
  resendId: string | null
  createdAt: string | null
  leaseUntil: string | null
  firstAttemptAt: string | null
  nextAttemptAt: string | null
  unknownOutcome: boolean
  claimToken: string | null
  channel: "email"
}

type CasaReservationMailSnapshot = {
  saved: boolean
  reservationId: string
  kind: CasaReservationMailKind
  revision: number
  status: ReservationStatus | null
  email: string | null
  customerName: string
  referenceCode: string
  date: string
  time: string
  partySize: number
  zoneName: string
  trackingToken: string | null
}

type CasaInvitationMailSnapshot = {
  kind: "invitation"
  email: string
  customerName: string
  token: string
}

type CasaMailOutcome =
  | { outcome: "not_saved" }
  | { outcome: "skipped"; reason: string }
  | { outcome: "held" }
  | { outcome: "sent"; id: string }
  | { outcome: "duplicate" }
  | { outcome: "failed"; reason: string }
  | { outcome: "in_flight" }
  | { outcome: "requires_review"; reason: string }

type CasaMailMode = "off" | "ready" | "misconfigured" | "emulator_blocked"

type CasaMailStore = {
  read(id: string): Promise<CasaMailJob | null>
  insert(id: string, job: CasaMailJob): Promise<boolean>
  commit(id: string, change: (job: CasaMailJob | null) => CasaMailJob | null): Promise<CasaMailJob | null>
  listDue(now: Date, limit: number): Promise<Array<{ id: string; job: CasaMailJob }>>
}

type CasaMailClock = {
  now?: Date
  since?: string | null
  recover?: boolean
}

export type {
  CasaInvitationMailSnapshot,
  CasaMailClock,
  CasaMailJob,
  CasaMailLinks,
  CasaMailMode,
  CasaMailOutcome,
  CasaMailStatus,
  CasaMailStore,
  CasaReservationMailSnapshot,
}