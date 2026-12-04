import type { CasaIdentity } from "@/lib/casa/membership"

/** Etiquetas de local solo cuando el acceso ya está verificado. No infiere Restaurant. */
function casaVenueLabels(input: { casa: boolean; restaurantRole: CasaIdentity["restaurantRole"] }) {
  const labels: string[] = []
  if (input.casa) labels.push("Casa")
  if (input.restaurantRole) labels.push("Restaurant")
  return labels
}

export { casaVenueLabels }
