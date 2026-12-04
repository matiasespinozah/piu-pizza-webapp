/** El hosting debe tener `PIU_MAINTENANCE_MODE=on` para que el administrador pueda activar el sitio en modo mantenimiento. */
function maintenanceHostingArmed(env: Record<string, string | undefined> = process.env) {
  return env.PIU_MAINTENANCE_MODE === "on"
}

/** Si el hosting está armado y todavía no hay documento, el sitio nace en mantenimiento. */
function maintenanceLocksUntilConfigured(env: Record<string, string | undefined> = process.env) {
  return maintenanceHostingArmed(env) && env.PIU_MAINTENANCE_IF_UNSET === "on"
}

const currentDeployLockId = "2026-12-03-noche"

/** El despliegue nuevo nace en mantenimiento aunque el documento diga apagado o traiga un release viejo. */
function maintenanceLockId(env: Record<string, string | undefined> = process.env) {
  if (env.PIU_MAINTENANCE_DEPLOY_LOCK !== "on") return null
  const id = env.PIU_MAINTENANCE_LOCK_ID?.trim()
  return id || currentDeployLockId
}

export { currentDeployLockId, maintenanceHostingArmed, maintenanceLockId, maintenanceLocksUntilConfigured }