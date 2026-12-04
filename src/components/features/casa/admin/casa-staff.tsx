"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Heading, Text } from "@/components/ui/typography"
import { casaOrdinaryPermissions, casaTemplates, type CasaTemplate } from "@/lib/casa/permissions"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

type Member = { uid: string; template: string; status: string; revision: number; permissions: string[]; labels: string[] }
type Invite = { id: string; email: string; template: string; status: string; expiresAt: string }
type Audit = { id: string; action: string; targetUid: string; at: string }
type Viewer = { uid: string; email: string; labels: string[] }

const templateLabel: Record<string, string> = {
  administrador: "Administración",
  reservas: "Reservas",
  carta: "Carta",
  mesero: "Mesero",
  lectura: "Lectura",
  personalizado: "Personalizado",
}

const headers = { "content-type": "application/json", [casaRequestHeader]: casaRequestValue }

async function load() {
  const response = await fetch("/admin/casa/staff", { headers: { [casaRequestHeader]: casaRequestValue } })
  const body = (await response.json()) as { ok?: boolean; viewer?: Viewer; members?: Member[]; invitations?: Invite[]; audit?: Audit[] }
  if (!response.ok || !body.ok) throw new Error(response.status === 403 ? "Solo el propietario gestiona el personal." : "No se pudo leer el personal.")
  return body
}

async function send(payload: Record<string, unknown>) {
  const response = await fetch("/admin/casa/staff", { method: "POST", headers, body: JSON.stringify(payload) })
  const body = (await response.json().catch(() => null)) as { result?: { token?: string } } | null
  if (!response.ok) throw new Error(response.status === 403 ? "Solo el propietario puede hacer este cambio." : "No se pudo guardar.")
  return body?.result?.token ?? ""
}

function CasaStaffBoard() {
  const [viewer, setViewer] = useState<Viewer | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [invitations, setInvitations] = useState<Invite[]>([])
  const [audit, setAudit] = useState<Audit[]>([])
  const [email, setEmail] = useState("")
  const [template, setTemplate] = useState<CasaTemplate>("carta")
  const [custom, setCustom] = useState<string[]>([])
  const [token, setToken] = useState("")
  const [acceptToken, setAcceptToken] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

  async function refresh() {
    const body = await load()
    setViewer(body.viewer ?? null)
    setMembers(body.members ?? [])
    setInvitations(body.invitations ?? [])
    setAudit(body.audit ?? [])
  }

  useEffect(() => {
    let gone = false
    load()
      .then((body) => {
        if (gone) return
        setViewer(body.viewer ?? null)
        setMembers(body.members ?? [])
        setInvitations(body.invitations ?? [])
        setAudit(body.audit ?? [])
      })
      .catch((caught: unknown) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "No se pudo leer el personal.")
      })
    return () => {
      gone = true
    }
  }, [])

  async function act(payload: Record<string, unknown>) {
    setPending(true)
    setError("")
    try {
      const created = await send(payload)
      if (created) setToken(created)
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-2">
        <Heading as="h1" size="h3">Personal</Heading>
        <Text tone="muted">Solo el propietario invita y cambia permisos. No se envía correo.</Text>
        {viewer ? <p className="text-sm text-olive">{viewer.labels.join(" · ")}</p> : null}
      </header>
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
      <form
        className="admin-sheet flex flex-col gap-3 rounded-2xl p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void act({ action: "invite", email, template, permissions: template === "personalizado" ? custom : [] })
        }}
      >
        <h2 className="font-heading text-lg font-bold text-olive">Invitación</h2>
        <FieldLabel htmlFor="casa-staff-email">Correo</FieldLabel>
        <Input id="casa-staff-email" type="email" value={email} className="min-h-11 bg-cream" onChange={(event) => setEmail(event.target.value)} />
        <FieldLabel htmlFor="casa-staff-template">Rol</FieldLabel>
        <select id="casa-staff-template" className="min-h-11 rounded-xl border border-olive-soft bg-cream px-3 text-olive" value={template} onChange={(event) => setTemplate(event.target.value as CasaTemplate)}>
          {casaTemplates.map((item) => (
            <option key={item} value={item}>{templateLabel[item]}</option>
          ))}
        </select>
        {template === "personalizado" ? (
          <ul className="flex flex-col gap-1">
            {casaOrdinaryPermissions.map((permission) => (
              <li key={permission}>
                <label className="flex min-h-11 items-center gap-2 text-sm text-olive">
                  <input
                    type="checkbox"
                    checked={custom.includes(permission)}
                    onChange={(event) => setCustom((current) => event.target.checked ? [...current, permission] : current.filter((item) => item !== permission))}
                  />
                  {permission}
                </label>
              </li>
            ))}
          </ul>
        ) : null}
        <Button type="submit" className="min-h-11" loading={pending}>Crear invitación</Button>
        {token ? <p className="break-all text-sm text-olive">Token de esta sesión, sin correo: {token}</p> : null}
      </form>
      <form
        className="admin-sheet flex flex-col gap-3 rounded-2xl p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void act({ action: "accept", token: acceptToken })
        }}
      >
        <h2 className="font-heading text-lg font-bold text-olive">Aceptar invitación</h2>
        <Text tone="muted">La acepta la cuenta cuyo correo coincide con la invitación.</Text>
        <Input value={acceptToken} className="min-h-11 bg-cream" onChange={(event) => setAcceptToken(event.target.value)} aria-label="Token de invitación" />
        <Button type="submit" variant="secondary" className="min-h-11" loading={pending}>Aceptar</Button>
      </form>
      <ul className="flex flex-col gap-2">
        {invitations.map((invite) => (
          <li key={invite.id} className="admin-sheet flex flex-col gap-2 rounded-2xl p-4">
            <p className="font-semibold text-olive">{invite.email}</p>
            <p className="text-sm text-olive-muted">{templateLabel[invite.template] ?? invite.template} · {invite.status}</p>
            {invite.status === "open" ? (
              <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "revoke-invite", id: invite.id })}>Revocar invitación</Button>
            ) : null}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2">
        {members.map((member) => (
          <li key={member.uid} className="admin-sheet flex flex-col gap-2 rounded-2xl p-4">
            <p className="font-heading text-lg font-bold text-olive">{member.uid}</p>
            <p className="text-sm text-olive-muted">{templateLabel[member.template] ?? member.template} · {member.status} · {member.labels.join(" · ")}</p>
            <div className="grid grid-cols-2 gap-2">
              {member.status === "active" ? (
                <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "suspend", uid: member.uid, expectedRevision: member.revision })}>Suspender</Button>
              ) : null}
              {member.status === "suspended" ? (
                <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "restore", uid: member.uid, expectedRevision: member.revision })}>Restaurar</Button>
              ) : null}
              {member.status !== "revoked" ? (
                <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "revoke", uid: member.uid, expectedRevision: member.revision })}>Revocar</Button>
              ) : null}
              <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "permissions", uid: member.uid, template: "lectura", permissions: [], expectedRevision: member.revision })}>Dejar en lectura</Button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-bold text-olive">Historial de permisos</h2>
        <ul className="flex flex-col gap-2">
          {audit.map((entry) => (
            <li key={entry.id} className="rounded-2xl border border-olive-line px-4 py-3 text-sm text-olive">
              {entry.action} · {entry.targetUid} · {entry.at}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export { CasaStaffBoard }
