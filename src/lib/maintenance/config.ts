/** El hosting debe tener `PIU_MAINTENANCE_MODE=on` para que el administrador pueda activar el sitio en modo mantenimiento. */
function maintenanceHostingArmed(env: Record<string, string | undefined> = process.env) {
  return env.PIU_MAINTENANCE_MODE === "on"
}

/** Si el hosting está armado y todavía no hay documento, el sitio nace en mantenimiento. */
function maintenanceLocksUntilConfigured(env: Record<string, string | undefined> = process.env) {
  return maintenanceHostingArmed(env) && env.PIU_MAINTENANCE_IF_UNSET === "on"
}

/** El despliegue nuevo nace en mantenimiento aunque el documento diga apagado, hasta que el propietario lo suelte. */
function maintenanceDeployLock(env: Record<string, string | undefined> = process.env) {
  return env.PIU_MAINTENANCE_DEPLOY_LOCK === "on"
}

export { maintenanceDeployLock, maintenanceHostingArmed, maintenanceLocksUntilConfigured }