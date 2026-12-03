/**
 * La preview no es una capacidad del registro: Casa sigue `disabled`.
 * No se enciende con un parámetro de la URL. En producción queda apagada
 * aunque alguien defina la variable en el hosting.
 */
function casaPreviewEnabled(env: Record<string, string | undefined> = process.env) {
  if (env.NODE_ENV === "production") return false
  if (env.PIU_FIREBASE_DATA === "on") return false
  return env.PIU_CASA_PREVIEW === "on"
}

/** El sitio público de Casa no se abre con la bandera de datos. Hace falta otra, que no está puesta. */
function casaPublicSiteEnabled(env: Record<string, string | undefined> = process.env) {
  return env.PIU_CASA_PUBLIC === "on" && env.PIU_CASA_PRODUCTION === "on" && env.NODE_ENV === "production"
}

export { casaPreviewEnabled, casaPublicSiteEnabled }
