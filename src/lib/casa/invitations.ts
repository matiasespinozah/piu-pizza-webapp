import { z } from "zod"

import { CasaAccessError } from "@/lib/casa/access"
import { CASA_BRANCH_ID } from "@/lib/casa/ids"
import { casaTemplates, permissionsForTemplate, type CasaTemplate } from "@/lib/casa/permissions"

/**
 * Contrato de una invitación futura de Casa. No crea cuentas, no envía correos
 * y no escribe el servicio de invitaciones de Restaurant.
 * La caducidad, el uso único y la concurrencia quedan para el Hito 7B.
 */
const casaInvitationSchema = z
  .object({
    branchId: z.literal(CASA_BRANCH_ID),
    template: z.enum(casaTemplates),
    permissions: z.array(z.string()).max(80).default([]),
    restaurantRole: z.null(),
  })
  .strict()

type CasaInvitationDraft = {
  branchId: typeof CASA_BRANCH_ID
  template: CasaTemplate
  permissions: ReturnType<typeof permissionsForTemplate>
}

function parseCasaInvitationDraft(data: unknown): CasaInvitationDraft {
  const parsed = casaInvitationSchema.safeParse(data)
  if (!parsed.success) throw new CasaAccessError("escalation")
  return {
    branchId: parsed.data.branchId,
    template: parsed.data.template,
    permissions: permissionsForTemplate(parsed.data.template, parsed.data.permissions),
  }
}

export { parseCasaInvitationDraft }
export type { CasaInvitationDraft }
