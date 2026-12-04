"use client"

import { useEffect, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Heading, Text } from "@/components/ui/typography"
import { casaOrdinaryPermissions, casaTemplates, type CasaTemplate } from "@/lib/casa/permissions"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

type Member = { uid: string; template: string; status: string; revision: number; permissions: string[]; labels: string[] }
type Invite = { id: string; email: string; template: string; status: string; expiresAt: string }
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
  const body = (await response.json()) as { ok?: boolean; viewer?: Viewer; members?: Member[]; invitations?: Invite[] }
  if (!response.ok || !body.ok) throw new Error(response.status === 403 ? "Solo el propietario gestiona el personal." : "No se pudo leer el personal.")
  return body
}

async function send(payload: Record<string, unknown>) {
  const response = await fetch("/admin/casa/staff", { method: "POST", headers, body: JSON.stringify(payload) })
  const body = (await response.json().catch(() => null)) as { result?: { token?: string } } | null
  if (!response.ok) throw new Error(response.status === 403 ? "Solo el propietario puede hacer este cambio." : "No se pudo guardar.")
  return body?.result?.token ?? ""
}

function whenLabel(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" }).format(date)
}

function CasaStaffBoard() {
  const [members, setMembers] = useState<Member[]>([])
  const [invitations, setInvitations] = useState<Invite[]>([])
  const [email, setEmail] = useState("")
  const [template, setTemplate] = useState<CasaTemplate>("administrador")
  const [custom, setCustom] = useState<string[]>([])
  const [token, setToken] = useState("")
  const [copied, setCopied] = useState(false)
  const [acceptToken, setAcceptToken] = useState("")
  const [roles, setRoles] = useState<Record<string, CasaTemplate>>({})
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

  async function refresh() {
    const body = await load()
    setMembers(body.members ?? [])
    setInvitations(body.invitations ?? [])
  }

  useEffect(() => {
    let gone = false
    load()
      .then((body) => {
        if (gone) return
        setMembers(body.members ?? [])
        setInvitations(body.invitations ?? [])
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

  const openInvites = invitations.filter((invite) => invite.status === "open")
  const usedInvites = invitations.filter((invite) => invite.status === "used" || invite.status === "accepted")
  const closedInvites = invitations.filter((invite) => invite.status !== "open" && invite.status !== "used" && invite.status !== "accepted")
  const groups = [
    { key: "active", title: "Empleados activos", empty: "Todavía no hay empleados activos.", rows: members.filter((member) => member.status === "active") },
    { key: "suspended", title: "Suspendidos o rechazados", empty: "No hay cuentas suspendidas ni rechazadas.", rows: members.filter((member) => member.status !== "active") },
  ]

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Heading as="h1" size="h3">Personal</Heading>
        <Text tone="muted">Invita a un trabajador y elige su rol. Al crear la cuenta entra al panel. Las solicitudes anteriores siguen en la lista de pendientes.</Text>
      </div>
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
      <form className="admin-card flex flex-col gap-4 p-4" onSubmit={(event) => { event.preventDefault(); setCopied(false); void act({ action: "invite", email, template, permissions: template === "personalizado" ? custom : [] }) }}>
        <div>
          <h2 className="font-heading text-lg font-bold text-olive">Nueva invitación</h2>
          <Text tone="muted" className="mt-1">El enlace es de un solo uso y se muestra una sola vez. Cuando la persona cree su cuenta, entra con el rol que elijas.</Text>
        </div>
        <div>
          <FieldLabel htmlFor="staff-invite-email">Correo del trabajador</FieldLabel>
          <Input id="staff-invite-email" type="email" required value={email} className="admin-control mt-2" onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div>
          <FieldLabel htmlFor="staff-invite-role">Rol</FieldLabel>
          <select id="staff-invite-role" className="admin-control mt-2 font-sans font-normal" value={template} onChange={(event) => setTemplate(event.target.value as CasaTemplate)}>
            {casaTemplates.map((item) => <option key={item} value={item}>{templateLabel[item]}</option>)}
          </select>
        </div>
        {template === "personalizado" ? (
          <ul className="flex flex-col gap-1">
            {casaOrdinaryPermissions.map((permission) => (
              <li key={permission}>
                <label className="flex min-h-11 items-center gap-2 text-sm text-olive">
                  <input type="checkbox" checked={custom.includes(permission)} onChange={(event) => setCustom((current) => event.target.checked ? [...current, permission] : current.filter((item) => item !== permission))} />
                  {permission}
                </label>
              </li>
            ))}
          </ul>
        ) : null}
        <Button type="submit" className="h-11 w-full sm:w-auto" loading={pending}>Crear invitación</Button>
        {token ? (
          <div className="flex flex-col gap-2">
            <p className="break-all text-sm text-olive">{token}</p>
            <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto" onClick={() => { void navigator.clipboard.writeText(token).then(() => setCopied(true)).catch(() => setCopied(false)) }}>{copied ? "Copiado" : "Copiar enlace"}</Button>
          </div>
        ) : null}
      </form>
      <div className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-bold text-olive">Invitaciones</h2>
        <InviteGroup title="Sin usar" empty="No hay invitaciones pendientes." rows={openInvites} pending={pending} onRevoke={(id) => void act({ action: "revoke-invite", id })} />
        <InviteGroup title="Utilizadas" empty="Todavía no se usa ninguna invitación." rows={usedInvites} pending={pending} />
        <InviteGroup title="Vencidas" empty="No hay invitaciones vencidas." rows={closedInvites} pending={pending} />
      </div>
      {groups.map((group) => (
        <div key={group.key} className="flex flex-col gap-3">
          <h2 className="font-heading text-lg font-bold text-olive">{group.title}</h2>
          {group.rows.length === 0 ? <Text tone="muted">{group.empty}</Text> : group.rows.map((member) => {
            const selected = roles[member.uid] ?? (casaTemplates.includes(member.template as CasaTemplate) ? member.template as CasaTemplate : "lectura")
            return (
              <article key={member.uid} className="admin-card flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-heading font-bold text-olive">{member.labels[0] || "Sin nombre"}</p>
                    <p className="truncate text-sm text-olive-muted">{member.uid}</p>
                  </div>
                  <Badge variant={member.status === "active" ? "solid" : "soft"}>{member.status === "active" ? "Activo" : member.status === "suspended" ? "Suspendido" : "Revocado"}</Badge>
                </div>
                <p className="text-sm text-olive">Rol: <span className="font-semibold">{templateLabel[member.template] ?? member.template}</span></p>
                <label className="flex flex-col gap-2 text-sm font-semibold text-olive">
                  Cambiar rol
                  <select className="admin-control font-sans font-normal" value={selected} onChange={(event) => setRoles((current) => ({ ...current, [member.uid]: event.target.value as CasaTemplate }))}>
                    {casaTemplates.map((item) => <option key={item} value={item}>{templateLabel[item]}</option>)}
                  </select>
                </label>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto" disabled={pending || selected === member.template} onClick={() => void act({ action: "permissions", uid: member.uid, template: selected, permissions: [], expectedRevision: member.revision })}>Guardar rol</Button>
                  {member.status === "active" ? <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto" disabled={pending} onClick={() => void act({ action: "suspend", uid: member.uid, expectedRevision: member.revision })}>Suspender</Button> : null}
                  {member.status === "suspended" ? <Button type="button" className="h-11 w-full sm:w-auto" disabled={pending} onClick={() => void act({ action: "restore", uid: member.uid, expectedRevision: member.revision })}>Reactivar</Button> : null}
                  {member.status !== "revoked" ? <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto" disabled={pending} onClick={() => void act({ action: "revoke", uid: member.uid, expectedRevision: member.revision })}>Revocar acceso</Button> : null}
                </div>
              </article>
            )
          })}
        </div>
      ))}
      <form className="admin-card flex flex-col gap-3 p-4" onSubmit={(event) => { event.preventDefault(); void act({ action: "accept", token: acceptToken }) }}>
        <h2 className="font-heading text-lg font-bold text-olive">Aceptar invitación</h2>
        <Text tone="muted">La acepta la cuenta cuyo correo coincide con la invitación.</Text>
        <Input value={acceptToken} className="admin-control" onChange={(event) => setAcceptToken(event.target.value)} aria-label="Token de invitación" />
        <Button type="submit" variant="secondary" className="h-11 w-full sm:w-auto" loading={pending}>Aceptar</Button>
      </form>
    </section>
  )
}

function InviteGroup({ title, empty, rows, pending, onRevoke }: { title: string; empty: string; rows: Invite[]; pending: boolean; onRevoke?: (id: string) => void }) {
  return (
    <section className="admin-card p-4">
      <h3 className="font-heading text-lg font-bold text-olive">{title}</h3>
      {rows.length === 0 ? <Text tone="muted" className="mt-2">{empty}</Text> : (
        <ul className="mt-3 flex flex-col gap-3">
          {rows.map((invite) => (
            <li key={invite.id} className="flex flex-col gap-3 border-t border-olive-line/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-olive">{invite.email}</p>
                <p className="text-sm text-olive-muted">{templateLabel[invite.template] ?? invite.template} · {invite.status === "open" ? `Vence el ${whenLabel(invite.expiresAt)}` : invite.status}</p>
              </div>
              {invite.status === "open" && onRevoke ? <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto" disabled={pending} onClick={() => onRevoke(invite.id)}>Revocar</Button> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export { CasaStaffBoard }
