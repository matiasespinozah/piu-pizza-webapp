import { casaTemplates, type CasaTemplate } from "@/lib/casa/permissions"

export type CasaInvitationPhase = "pending" | "used" | "expired" | "revoked"

export type CasaStaffMemberCard = {
  uid: string
  name: string
  email: string
  template: CasaTemplate | string
  roleLabel: string
  status: "active" | "suspended" | "revoked" | string
  emailVerified: boolean
  revision: number
}

export type CasaInvitationCard = {
  id: string
  email: string
  roleLabel: string
  phase: CasaInvitationPhase
  when: string
}

const templateLabel: Record<string, string> = {
  administrador: "Administración",
  reservas: "Reservas",
  carta: "Carta",
  mesero: "Mesero",
  lectura: "Lectura",
  personalizado: "Personalizado",
}

function casaRoleLabel(template: string) {
  return templateLabel[template] ?? template
}

function casaInvitePhase(status: string, expiresAt: string, now = Date.now()) {
  if (status === "used" || status === "accepted") return "used" as const
  if (status === "revoked") return "revoked" as const
  if (status === "expired") return "expired" as const
  const ends = Date.parse(expiresAt)
  if (status === "open" && Number.isFinite(ends) && ends < now) return "expired" as const
  if (status === "open") return "pending" as const
  return "expired" as const
}

function normalizeCasaTemplate(value: string): CasaTemplate {
  return (casaTemplates as readonly string[]).includes(value) ? (value as CasaTemplate) : "lectura"
}

export { casaInvitePhase, casaRoleLabel, normalizeCasaTemplate, templateLabel }