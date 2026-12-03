/** El hosting debe tener `PIU_MAINTENANCE_MODE=on` para que el administrador pueda activar el sitio en modo mantenimiento. */
function maintenanceHostingArmed(env: Record<string, string | undefined> = process.env) {
  return env.PIU_MAINTENANCE_MODE === "on"
}

export { maintenanceHostingArmed }