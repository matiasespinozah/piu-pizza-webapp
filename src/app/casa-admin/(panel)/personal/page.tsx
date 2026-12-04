import type { Metadata } from "next"

import { CasaStaffInviteForm } from "@/components/features/casa/admin/casa-staff-invite-form"
import { CasaStaffInviteList, type CasaInvitationCard } from "@/components/features/casa/admin/casa-staff-invite-list"
import { CasaStaffRoster, type CasaStaffMemberCard } from "@/components/features/casa/admin/casa-staff-roster"
import { casaInvitePhase, casaRoleLabel } from "@/lib/casa/admin/staff-view"
import { Heading, Text } from "@/components/ui/typography"
import { CasaDataError } from "@/lib/casa/errors"
import { firebaseDataAccessEnabled } from "@/lib/firebase/access"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { readCasaStaffBoard } from "@/server/casa/admin/staff"

export const instant = false

export const metadata: Metadata = { title: "Personal", robots: { index: false, follow: false } }

function whenLabel(iso: string) {
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Santiago",
  }).format(new Date(iso))
}

export default async function CasaPersonalPage() {
  await requireCasaSection("personal")
  const identity = await readCasaSession()
  if (!identity || !firebaseDataAccessEnabled()) {
    return (
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <Heading as="h1" size="h3">
          Personal
        </Heading>
        <Text>
          Las invitaciones escriben en Firestore de Casa. En este servidor el acceso está apagado, así que desde aquí no se crea ninguna cuenta. Para
          ensayarlas usa el emulador, sin encender el proyecto real.
        </Text>
      </section>
    )
  }

  let board
  try {
    board = await readCasaStaffBoard(identity)
  } catch (error) {
    if (error instanceof CasaDataError) {
      return (
        <section className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          <Heading as="h1" size="h3">
            Personal
          </Heading>
          <Text>No se pudo leer el personal de Casa en este entorno.</Text>
        </section>
      )
    }
    throw error
  }

  const invites: CasaInvitationCard[] = board.invitations.map((invite) => {
    const phase = casaInvitePhase(invite.status, invite.expiresAt)
    return {
      id: invite.id,
      email: invite.email,
      roleLabel: casaRoleLabel(invite.template),
      phase,
      when: whenLabel(phase === "used" && invite.usedAt ? invite.usedAt : invite.expiresAt),
    }
  })

  const members: CasaStaffMemberCard[] = board.members.map((member) => ({
    uid: member.uid,
    name: member.name,
    email: member.email,
    template: member.template,
    roleLabel: casaRoleLabel(member.template),
    status: member.status,
    emailVerified: member.emailVerified,
    revision: member.revision,
  }))

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Heading as="h1" size="h3">
          Personal
        </Heading>
        <Text tone="muted">Invita a un trabajador y elige su rol. Al crear la cuenta entra al panel. Las solicitudes anteriores siguen en la lista de pendientes.</Text>
      </div>
      <CasaStaffInviteForm />
      <div className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-bold text-olive">Invitaciones</h2>
        <CasaStaffInviteList invites={invites} />
      </div>
      <CasaStaffRoster members={members} />
    </section>
  )
}