import type { CasaPermission, CasaTemplate } from "@/lib/casa/permissions"

/** Secciones visibles del panel. El permiso es la fuente; la etiqueta no autoriza. */
const casaAdminNav = [
  { href: "/casa-admin", section: "inicio", label: "Inicio", permission: null, mobile: true },
  { href: "/casa-admin/reservas", section: "reservas", label: "Reservas", permission: "reservations.read", mobile: true },
  { href: "/casa-admin/atencion", section: "atencion", label: "Atención", permission: "service.read", mobile: true },
  { href: "/casa-admin/mesas", section: "mesas", label: "Mesas", permission: "tables.read", mobile: true },
  { href: "/casa-admin/reservas/disponibilidad", section: "disponibilidad", label: "Disponibilidad", permission: "availability.read", mobile: false },
  { href: "/casa-admin/carta", section: "carta", label: "Carta", permission: "catalog.read", mobile: true },
  { href: "/casa-admin/configuracion", section: "configuracion", label: "Configuración", permission: "settings.read", mobile: false },
  { href: "/casa-admin/personal", section: "personal", label: "Personal", permission: "staff.read", mobile: false },
  { href: "/casa-admin/metricas", section: "metricas", label: "Métricas", permission: "metrics.read", mobile: false },
] as const

type CasaAdminSection = (typeof casaAdminNav)[number]["section"]
type CasaAdminNavItem = (typeof casaAdminNav)[number]

function casaSectionsFor(permissions: readonly CasaPermission[]) {
  return casaAdminNav.filter((item) => item.permission === null || permissions.includes(item.permission))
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

export { casaAdminNav, casaRoleLabel, casaSectionsFor }
export type { CasaAdminNavItem, CasaAdminSection }
