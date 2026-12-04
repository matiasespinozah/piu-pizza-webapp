"use client"

import { useActionState, useState } from "react"

import { Button } from "@/components/ui/button"
import { FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Text } from "@/components/ui/typography"
import { casaOrdinaryPermissions, casaTemplates, type CasaTemplate } from "@/lib/casa/permissions"
import { templateLabel } from "@/lib/casa/admin/staff-view"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

import "@/components/features/admin/admin-shell.css"

type InviteFormState =
  | { ok: true; link: string; email: string; expiresAt: string }
  | { ok: false; message: string }
  | null

async function createCasaInvitation(_current: InviteFormState, formData: FormData): Promise<InviteFormState> {
  const template = String(formData.get("template") ?? "administrador")
  const permissions =
    template === "personalizado"
      ? casaOrdinaryPermissions.filter((permission) => formData.get(`perm-${permission}`) === "on")
      : []
  const response = await fetch("/admin/casa/staff", {
    method: "POST",
    headers: { "content-type": "application/json", [casaRequestHeader]: casaRequestValue },
    body: JSON.stringify({
      action: "invite",
      email: formData.get("email"),
      template,
      permissions,
    }),
  })
  const body = (await response.json().catch(() => null)) as {
    ok?: boolean
    result?: { email?: string; expiresAt?: string; token?: string; link?: string | null }
  } | null
  const result = body?.result
  const link =
    (typeof result?.link === "string" && result.link) ||
    (typeof result?.token === "string" && typeof window !== "undefined"
      ? `${window.location.origin}/casa-admin/login?invite=${encodeURIComponent(result.token)}`
      : "")
  if (body?.ok && result?.email && result.expiresAt && link) {
    return { ok: true, link, email: result.email, expiresAt: result.expiresAt }
  }
  return { ok: false, message: response.status === 403 ? "Solo el propietario puede invitar." : "No pudimos crear la invitación." }
}

function CasaStaffInviteForm() {
  const [state, action, pending] = useActionState(createCasaInvitation, null)
  const [copied, setCopied] = useState(false)
  const [template, setTemplate] = useState<CasaTemplate>("administrador")

  async function copy() {
    if (!state?.ok) return
    try {
      await navigator.clipboard.writeText(state.link)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="admin-card flex flex-col gap-4 p-4">
      <div>
        <h2 className="font-heading text-lg font-bold text-olive">Nueva invitación</h2>
        <Text tone="muted" className="mt-1">
          El enlace es de un solo uso, vence en 48 horas y se muestra una sola vez. Cuando la persona cree su cuenta, entra con el rol que elijas.
        </Text>
      </div>
      <form action={action} className="flex flex-col gap-4" onSubmit={() => setCopied(false)}>
        <div>
          <FieldLabel htmlFor="casa-staff-invite-email">Correo del trabajador</FieldLabel>
          <Input id="casa-staff-invite-email" name="email" type="email" inputMode="email" autoComplete="off" spellCheck={false} required className="admin-control mt-2" />
        </div>
        <div>
          <FieldLabel htmlFor="casa-staff-invite-role">Rol</FieldLabel>
          <select id="casa-staff-invite-role" name="template" value={template} className="admin-control mt-2 font-sans font-normal" onChange={(event) => setTemplate(event.target.value as CasaTemplate)}>
            {casaTemplates.map((item) => (
              <option key={item} value={item}>
                {templateLabel[item]}
              </option>
            ))}
          </select>
        </div>
        {template === "personalizado" ? (
          <ul className="flex flex-col gap-1">
            {casaOrdinaryPermissions.map((permission) => (
              <li key={permission}>
                <label className="flex min-h-11 items-center gap-2 text-sm text-olive">
                  <input type="checkbox" name={`perm-${permission}`} className="size-5 accent-olive" />
                  {permission}
                </label>
              </li>
            ))}
          </ul>
        ) : null}
        <FieldError>{state && !state.ok ? state.message : null}</FieldError>
        <Button type="submit" className="h-11 w-full sm:w-auto" loading={pending}>
          {pending ? "Generando" : "Generar invitación"}
        </Button>
      </form>
      {state?.ok ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-cream/70 p-3">
          <p className="text-sm text-olive">
            Invitación para <span className="font-semibold">{state.email}</span>. Cópiala ahora: no vuelve a mostrarse.
          </p>
          <p className="break-all font-label text-xs leading-5 text-olive-muted">{state.link}</p>
          <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto" onClick={() => void copy()}>
            {copied ? "Enlace copiado" : "Copiar enlace"}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export { CasaStaffInviteForm }