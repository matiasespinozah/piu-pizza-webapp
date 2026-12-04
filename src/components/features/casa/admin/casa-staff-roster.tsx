"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/typography"
import { casaOrdinaryPermissions, casaTemplates, type CasaTemplate } from "@/lib/casa/permissions"
import { normalizeCasaTemplate, templateLabel, type CasaStaffMemberCard } from "@/lib/casa/admin/staff-view"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

const groups: { key: "active" | "closed"; title: string; empty: string }[] = [
  { key: "active", title: "Empleados activos", empty: "Todavía no hay empleados activos." },
  { key: "closed", title: "Suspendidos o rechazados", empty: "No hay cuentas suspendidas ni rechazadas." },
]

function statusLabel(status: string) {
  if (status === "active") return "Activo"
  if (status === "suspended") return "Suspendido"
  return "Revocado"
}

function groupOf(status: string): "active" | "closed" {
  return status === "active" ? "active" : "closed"
}

async function send(body: Record<string, unknown>) {
  const response = await fetch("/admin/casa/staff", {
    method: "POST",
    headers: { "content-type": "application/json", [casaRequestHeader]: casaRequestValue },
    body: JSON.stringify(body),
  })
  const result = (await response.json().catch(() => null)) as { ok?: boolean } | null
  return result?.ok ? { ok: true as const } : { ok: false as const, message: "No pudimos actualizar el acceso." }
}

function CasaStaffRoster({ members }: { members: CasaStaffMemberCard[] }) {
  const router = useRouter()
  const [pendingId, setPendingId] = useState("")
  const [error, setError] = useState("")
  const [roles, setRoles] = useState<Record<string, CasaTemplate>>({})
  const [custom, setCustom] = useState<Record<string, string[]>>({})
  const [confirmRevoke, setConfirmRevoke] = useState("")

  function roleFor(member: CasaStaffMemberCard): CasaTemplate {
    return roles[member.uid] ?? normalizeCasaTemplate(member.template)
  }

  async function run(uid: string, body: Record<string, unknown>) {
    setPendingId(uid)
    setError("")
    const result = await send(body)
    setPendingId("")
    if (!result.ok) {
      setError(result.message)
      return
    }
    setConfirmRevoke("")
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        const rows = members.filter((member) => groupOf(member.status) === group.key)
        return (
          <section key={group.key} className="flex flex-col gap-3">
            <h2 className="font-heading text-lg font-bold text-olive">{group.title}</h2>
            {rows.length === 0 ? (
              <Text tone="muted">{group.empty}</Text>
            ) : (
              rows.map((member) => {
                const selected = roleFor(member)
                const permissions = custom[member.uid] ?? []
                return (
                  <article key={member.uid} className="admin-card flex flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-heading font-bold text-olive">{member.name || "Sin nombre"}</p>
                        <p className="truncate text-sm text-olive-muted">{member.email || member.uid}</p>
                      </div>
                      <Badge variant={member.status === "active" ? "solid" : "soft"}>{statusLabel(member.status)}</Badge>
                    </div>
                    <p className="text-sm text-olive">
                      Rol: <span className="font-semibold">{member.roleLabel}</span>
                    </p>
                    {member.emailVerified === false ? (
                      <p className="text-sm text-terracotta">Debe verificar su correo antes de confiar plenamente en esta cuenta.</p>
                    ) : null}
                    <label className="flex flex-col gap-2 text-sm font-semibold text-olive">
                      Cambiar rol
                      <select
                        className="admin-control font-sans font-normal"
                        value={selected}
                        onChange={(event) => setRoles((current) => ({ ...current, [member.uid]: event.target.value as CasaTemplate }))}
                      >
                        {casaTemplates.map((item) => (
                          <option key={item} value={item}>
                            {templateLabel[item]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {selected === "personalizado" ? (
                      <ul className="flex flex-col gap-1">
                        {casaOrdinaryPermissions.map((permission) => (
                          <li key={permission}>
                            <label className="flex min-h-11 items-center gap-2 text-sm text-olive">
                              <input
                                type="checkbox"
                                checked={permissions.includes(permission)}
                                onChange={(event) =>
                                  setCustom((current) => ({
                                    ...current,
                                    [member.uid]: event.target.checked
                                      ? [...(current[member.uid] ?? []), permission]
                                      : (current[member.uid] ?? []).filter((item) => item !== permission),
                                  }))
                                }
                              />
                              {permission}
                            </label>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                      {member.status === "active" ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-11 w-full sm:w-auto"
                            loading={pendingId === member.uid}
                            disabled={selected === normalizeCasaTemplate(member.template)}
                            onClick={() =>
                              void run(member.uid, {
                                action: "permissions",
                                uid: member.uid,
                                template: selected,
                                permissions: selected === "personalizado" ? permissions : [],
                                expectedRevision: member.revision,
                              })
                            }
                          >
                            Guardar rol
                          </Button>
                          <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto" loading={pendingId === member.uid} onClick={() => void run(member.uid, { action: "suspend", uid: member.uid, expectedRevision: member.revision })}>
                            Suspender
                          </Button>
                        </>
                      ) : null}
                      {member.status === "suspended" ? (
                        <Button type="button" className="h-11 w-full sm:w-auto" loading={pendingId === member.uid} onClick={() => void run(member.uid, { action: "restore", uid: member.uid, expectedRevision: member.revision })}>
                          Reactivar
                        </Button>
                      ) : null}
                      {member.status === "active" || member.status === "suspended" ? (
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-11 w-full sm:w-auto"
                          loading={pendingId === member.uid}
                          onClick={() => {
                            if (confirmRevoke !== member.uid) {
                              setConfirmRevoke(member.uid)
                              return
                            }
                            void run(member.uid, { action: "revoke", uid: member.uid, expectedRevision: member.revision })
                          }}
                        >
                          {confirmRevoke === member.uid ? "Confirmar revocación" : "Revocar acceso"}
                        </Button>
                      ) : null}
                    </div>
                  </article>
                )
              })
            )}
          </section>
        )
      })}
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
    </div>
  )
}

export { CasaStaffRoster }
export type { CasaStaffMemberCard }