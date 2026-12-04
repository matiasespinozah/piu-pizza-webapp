"use client"

import { Text } from "@/components/ui/typography"

function EmulatorLoginHint() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST) return null

  const port = typeof window !== "undefined" ? window.location.port : ""
  const emulatorConfigured = Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST)
  const demoProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith("demo-")

  if (port === "3020" || port === "3025") {
    return (
      <Text size="sm" tone="muted">
        Estás en el servidor de <span className="font-semibold text-foreground">producción local</span> (puerto {port}). Las cuentas de prueba entran solo en{" "}
        <span className="font-semibold text-foreground">http://127.0.0.1:3000/admin/login</span> con <span className="font-semibold text-foreground">pnpm emulators:local</span> y{" "}
        <span className="font-semibold text-foreground">dev</span> con variables de emulador.
      </Text>
    )
  }

  if (emulatorConfigured && demoProject) return null

  return (
    <Text size="sm" tone="muted">
      Para <span className="font-semibold text-foreground">propietario.local@piu.test</span> hace falta el emulador Auth, variables en{" "}
      <span className="font-semibold text-foreground">.env.local</span>, <span className="font-semibold text-foreground">pnpm seed:local</span> y reiniciar{" "}
      <span className="font-semibold text-foreground">next dev</span> en el puerto 3000. Contraseña:{" "}
      <span className="font-semibold text-foreground">clave-ficticia-1</span> (16 caracteres, con guiones).
    </Text>
  )
}

export { EmulatorLoginHint }