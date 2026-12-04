"use client"

import { useState, type FormEvent } from "react"
import { EyeIcon, EyeOffIcon } from "lucide-react"
import { inMemoryPersistence, setPersistence, signInWithEmailAndPassword, signOut } from "firebase/auth"

import { Button } from "@/components/ui/button"
import { FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { EmulatorLoginHint } from "@/components/features/admin/emulator-login-hint"
import { getClientAuth } from "@/lib/firebase/client-auth"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

function messageForFirebase(code: string) {
  if (code === "auth/user-disabled") return "Esta cuenta está deshabilitada."
  if (code === "auth/too-many-requests") return "Demasiados intentos. Espera un momento y vuelve a intentar."
  if (code === "auth/network-request-failed") return "No hay conexión con el servicio de acceso."
  if (
    code === "auth/invalid-credential" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found" ||
    code === "auth/invalid-email"
  ) {
    return "El correo o la contraseña no son correctos."
  }
  return "No pudimos iniciar sesión. Inténtalo de nuevo."
}

function CasaLoginForm({ initialInviteToken = "" }: { initialInviteToken?: string }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [token, setToken] = useState(initialInviteToken)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const nextEmail = email.trim()
    if (!nextEmail.includes("@") || password.length === 0) {
      setError("Ingresa el correo y la contraseña.")
      return
    }

    setPending(true)
    setError("")
    const auth = getClientAuth()
    try {
      await setPersistence(auth, inMemoryPersistence)
      const credential = await signInWithEmailAndPassword(auth, nextEmail, password)
      const idToken = await credential.user.getIdToken(true)
      const response = await fetch("/admin/casa/session", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [casaRequestHeader]: casaRequestValue,
        },
        body: JSON.stringify({ idToken }),
      })
      const body: unknown = await response.json().catch(() => null)
      const casa = typeof body === "object" && body !== null && "casa" in body && body.casa === true
      const invitation = token.trim()
      if (response.ok && invitation) {
        const accepted = await fetch("/admin/casa/invitations/accept", {
          method: "POST",
          headers: { "content-type": "application/json", [casaRequestHeader]: casaRequestValue },
          body: JSON.stringify({ token: invitation }),
        })
        if (!accepted.ok && !casa) {
          setError("La invitación no corresponde a esta cuenta.")
          return
        }
      } else if (!response.ok || !casa) {
        setError(response.status === 404 ? "Casa no está disponible." : "Esta cuenta no tiene acceso a Casa PIÙ.")
        return
      }
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa para aplicar la cookie
      window.location.assign("/casa-admin")
    } catch (caught) {
      const code = typeof caught === "object" && caught && "code" in caught ? String(caught.code) : ""
      setError(messageForFirebase(code))
    } finally {
      await signOut(auth).catch(() => undefined)
      setPending(false)
    }
  }

  return (
    <form className="flex flex-col gap-5" method="post" action="/casa-admin/login" onSubmit={onSubmit} noValidate>
      <div>
        <FieldLabel htmlFor="casa-admin-email">Correo electrónico</FieldLabel>
        <Input
          id="casa-admin-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          spellCheck={false}
          value={email}
          className="mt-2 bg-cream"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "casa-admin-login-error" : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div>
        <FieldLabel htmlFor="casa-admin-password">Contraseña</FieldLabel>
        <div className="relative mt-2">
          <Input
            id="casa-admin-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            className="bg-cream pr-14"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "casa-admin-login-error" : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-0 right-0"
            aria-pressed={showPassword}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            onClick={() => setShowPassword((current) => !current)}
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </Button>
        </div>
      </div>
      <div>
        <FieldLabel htmlFor="casa-admin-invite">Invitación, si todavía no tienes acceso</FieldLabel>
        <Input
          id="casa-admin-invite"
          value={token}
          autoComplete="off"
          spellCheck={false}
          className="mt-2 bg-cream"
          onChange={(event) => setToken(event.target.value)}
        />
      </div>
      <EmulatorLoginHint />
      <FieldError id="casa-admin-login-error">{error || null}</FieldError>
      <Button type="submit" className="w-full" loading={pending}>
        {pending ? "Iniciando sesión" : "Iniciar sesión"}
      </Button>
    </form>
  )
}

export { CasaLoginForm }
