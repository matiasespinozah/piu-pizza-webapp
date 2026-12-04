import type { CasaPermission, CasaTemplate } from "@/lib/casa/permissions"

/**
 * Mismo orden que el panel de Restaurant.
 * Atención, mesas y métricas siguen existiendo, pero no como secciones extra del menú:
 * el mesero entra a Atención, las mesas viven en Configuración y las métricas en el inicio.
 */
const casaAdminNav = [
  { href: "/casa-admin", section: "inicio", label: "Inicio", permission: null, mobile: true },
  { href: "/casa-admin/reservas", section: "reservas", label: "Reservas", permission: "reservations.read", mobile: true },
  { href: "/casa-admin/reservas/disponibilidad", section: "disponibilidad", label: "Disponibilidad", permission: "availability.read", mobile: false },
  { href: "/casa-admin/carta", section: "carta", label: "Carta", permission: "catalog.read", mobile: true },
  { href: "/casa-admin/configuracion", section: "configuracion", label: "Configuración", permission: "settings.read", mobile: true },
  { href: "/casa-admin/personal", section: "personal", label: "Personal", permission: "staff.read", mobile: false },
  { href: "/casa-admin/atencion", section: "atencion", label: "Atención", permission: "service.read", mobile: false },
  { href: "/casa-admin/mesas", section: "mesas", label: "Mesas", permission: "tables.read", mobile: false },
  { href: "/casa-admin/metricas", section: "metricas", label: "Métricas", permission: "metrics.read", mobile: false },
] as const

type CasaAdminSection = (typeof casaAdminNav)[number]["section"]
type CasaAdminNavItem = (typeof casaAdminNav)[number]

const hiddenFromAdminNav = new Set<CasaAdminSection>(["atencion", "mesas", "metricas"])

function isCasaServiceOnly(permissions: readonly CasaPermission[]) {
  return (
    permissions.includes("service.read") &&
    !permissions.includes("reservations.confirm") &&
    !permissions.includes("catalog.read") &&
    !permissions.includes("settings.read")
  )
}

function casaSectionsFor(permissions: readonly CasaPermission[]) {
  if (isCasaServiceOnly(permissions)) return casaAdminNav.filter((item) => item.section === "atencion")
  return casaAdminNav.filter((item) => {
    if (hiddenFromAdminNav.has(item.section)) return false
    return item.permission === null || permissions.includes(item.permission)
  })
}

function casaCanOpen(section: CasaAdminSection, permissions: readonly CasaPermission[]) {
  if (isCasaServiceOnly(permissions)) return section === "atencion"
  const item = casaAdminNav.find((entry) => entry.section === section)
  if (!item || hiddenFromAdminNav.has(section)) {
    if (section === "metricas") return permissions.includes("metrics.read")
    if (section === "mesas") return permissions.includes("tables.read") || permissions.includes("settings.read")
    if (section === "atencion") return permissions.includes("service.read")
    return false
  }
  return item.permission === null || permissions.includes(item.permission)
}

function casaRoleLabel(owner: boolean, template: CasaTemplate | null) {
  if (owner) return "Propietario"
  if (template === "administrador") return "Administración"
  if (template === "reservas") return "Reservas"
  if (template === "carta") return "Carta"
  if (template === "mesero") return "Mesero"
  if (template === "lectura") return "Lectura"
  return "Personalizado"
}

export { casaAdminNav, casaCanOpen, casaRoleLabel, casaSectionsFor, isCasaServiceOnly }
export type { CasaAdminNavItem, CasaAdminSection }
