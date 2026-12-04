import { CasaAccessError } from "@/lib/casa/access"

/**
 * Permisos ordinarios de Casa. Una plantilla los copia al documento:
 * cambiar la plantilla después no reescribe a quien ya la tenía.
 * Los de personal solo los tiene el propietario global, nunca una membresía.
 */
const casaOrdinaryPermissions = [
  "reservations.read",
  "reservations.create",
  "reservations.confirm",
  "reservations.reject",
  "reservations.cancel",
  "reservations.reschedule",
  "reservations.propose",
  "reservations.assign",
  "reservations.note",
  "service.read",
  "service.arrive",
  "service.complete",
  "tables.read",
  "tables.manage",
  "zones.read",
  "zones.manage",
  "combinations.manage",
  "availability.read",
  "availability.manage",
  "blocks.manage",
  "exceptions.manage",
  "catalog.read",
  "categories.manage",
  "products.create",
  "products.update",
  "products.delete",
  "products.price",
  "products.availability",
  "products.images",
  "catalog.publish",
  "settings.read",
  "settings.hours",
  "settings.capacity",
  "settings.policies",
  "metrics.read",
  "backups.read",
  "audit.read",
] as const

const casaOwnerPermissions = ["staff.read", "staff.invite", "staff.permissions", "staff.suspend"] as const

const casaPermissions = [...casaOrdinaryPermissions, ...casaOwnerPermissions] as const

/** Contratos del catálogo cuya pantalla o acción todavía no existe. */
const casaPendingPermissions = [
  "reservations.propose",
  "reservations.assign",
  "reservations.note",
  "metrics.read",
  "backups.read",
  "products.images",
] as const

const casaTemplates = ["administrador", "reservas", "carta", "mesero", "lectura", "personalizado"] as const

type CasaPermission = (typeof casaPermissions)[number]
type CasaOrdinaryPermission = (typeof casaOrdinaryPermissions)[number]
type CasaTemplate = (typeof casaTemplates)[number]

const reservations: CasaOrdinaryPermission[] = [
  "reservations.read",
  "reservations.create",
  "reservations.confirm",
  "reservations.reject",
  "reservations.cancel",
  "reservations.reschedule",
  "reservations.propose",
  "reservations.assign",
  "reservations.note",
]

const catalog: CasaOrdinaryPermission[] = [
  "catalog.read",
  "categories.manage",
  "products.create",
  "products.update",
  "products.delete",
  "products.price",
  "products.availability",
  "products.images",
  "catalog.publish",
]

const floor: CasaOrdinaryPermission[] = [
  "tables.read",
  "tables.manage",
  "zones.read",
  "zones.manage",
  "combinations.manage",
  "availability.read",
  "availability.manage",
  "blocks.manage",
  "exceptions.manage",
]

const settings: CasaOrdinaryPermission[] = ["settings.read", "settings.hours", "settings.capacity", "settings.policies"]

const reads: CasaOrdinaryPermission[] = [
  "reservations.read",
  "service.read",
  "tables.read",
  "zones.read",
  "availability.read",
  "catalog.read",
  "settings.read",
  "metrics.read",
  "backups.read",
  "audit.read",
]

const templatePermissions: Record<Exclude<CasaTemplate, "personalizado">, readonly CasaOrdinaryPermission[]> = {
  administrador: [...reservations, "service.read", "service.arrive", "service.complete", ...floor, ...catalog, ...settings, "metrics.read", "backups.read", "audit.read"],
  reservas: [...reservations, "service.read", "tables.read", "zones.read", "availability.read"],
  carta: [...catalog],
  mesero: ["service.read", "service.arrive", "service.complete", "reservations.read", "reservations.assign", "tables.read", "zones.read"],
  lectura: reads,
}

function isCasaPermission(value: string): value is CasaPermission {
  return (casaPermissions as readonly string[]).includes(value)
}

function isOrdinaryPermission(value: string): value is CasaOrdinaryPermission {
  return (casaOrdinaryPermissions as readonly string[]).includes(value)
}

function isOwnerPermission(value: string) {
  return (casaOwnerPermissions as readonly string[]).includes(value)
}

function permissionsForTemplate(template: CasaTemplate, custom: readonly string[] = []) {
  if (template !== "personalizado") return [...templatePermissions[template]]
  const chosen: CasaOrdinaryPermission[] = []
  for (const permission of custom) {
    if (isOwnerPermission(permission)) throw new CasaAccessError("escalation")
    if (!isOrdinaryPermission(permission)) throw new CasaAccessError("unknown-permission")
    if (!chosen.includes(permission)) chosen.push(permission)
  }
  return chosen
}

function permissionReadiness(permission: CasaPermission) {
  return (casaPendingPermissions as readonly string[]).includes(permission) ? "contract" : "ready"
}

export {
  casaOrdinaryPermissions,
  casaOwnerPermissions,
  casaPendingPermissions,
  casaPermissions,
  casaTemplates,
  isCasaPermission,
  isOrdinaryPermission,
  isOwnerPermission,
  permissionReadiness,
  permissionsForTemplate,
}
export type { CasaOrdinaryPermission, CasaPermission, CasaTemplate }
