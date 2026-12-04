const loginPaths = new Set([
  "/admin/login",
  "/casa-admin/login",
  "/mantenimiento",
])

const loginApiPathSuffixes = [
  "/admin/session",
  "/admin/casa/session",
  "/api/admin/join",
]

const cronApiPathSuffixes = [
  "/api/admin/reservations/sweep",
  "/api/admin/reservations/mail",
  "/api/casa/reminders",
]

const maintenanceApiPathSuffixes = ["/api/admin/maintenance"]

function normalizePath(path: string) {
  if (!path || path === "/") return "/"
  return path.replace(/\/$/, "") || "/"
}

function isMaintenanceLoginPath(path: string) {
  return loginPaths.has(normalizePath(path))
}

function isMaintenanceCronApi(path: string) {
  const next = normalizePath(path)
  return cronApiPathSuffixes.some((item) => next === item || next.endsWith(item))
}

function isMaintenanceLoginApi(path: string) {
  const next = normalizePath(path)
  return loginApiPathSuffixes.some((item) => next === item || next.endsWith(item))
}

function isMaintenanceExemptPath(path: string) {
  const next = normalizePath(path)
  if (isMaintenanceLoginPath(next)) return true
  if (next.startsWith("/_next")) return true
  if (/\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml|css|js|woff2?)$/i.test(next)) return true
  return false
}

function isMaintenanceExemptApi(path: string) {
  const next = normalizePath(path)
  if (isMaintenanceLoginApi(next)) return true
  if (isMaintenanceCronApi(next)) return true
  if (maintenanceApiPathSuffixes.some((item) => next === item || next.endsWith(item))) return true
  return false
}

export {
  isMaintenanceCronApi,
  isMaintenanceExemptApi,
  isMaintenanceExemptPath,
  isMaintenanceLoginApi,
  isMaintenanceLoginPath,
}