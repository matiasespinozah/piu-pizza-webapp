/** Cookie propia de Casa. No reemplaza ni borra `piu_session`. */
const casaSessionCookieName = "piu_casa_session"

/** Ticket de emisión propio de Casa; evita que una cookie revocada vuelva a valer si Auth reutiliza bytes. */
const casaSessionHandleCookieName = "piu_casa_session_handle"

/** Ocho horas, el mismo turno que el panel. Firebase no emite cookies de menos de cinco minutos. */
const casaSessionMaxAgeMs = 8 * 60 * 60 * 1000

const casaRequestHeader = "x-piu-casa-requested-with"
const casaRequestValue = "casa-session"

function casaSessionIsExpired(expSeconds: unknown, nowMs = Date.now()) {
  if (typeof expSeconds !== "number" || !Number.isFinite(expSeconds)) return true
  return expSeconds * 1000 <= nowMs
}

/**
 * El ingreso de Casa exige el mismo origen y un encabezado que otra página no puede falsificar.
 * En local el emulador es HTTP, así que la cookie no lleva Secure.
 * En producción esta capa ni siquiera abre sesión: el destino futuro, con HTTPS, sí la llevaría.
 */
function casaRequestIsTrusted(input: {
  origin: string | null
  host: string | null
  forwardedHost: string | null
  requestedWith: string | null
}) {
  if (input.requestedWith !== casaRequestValue) return false
  if (!input.origin) return false
  let originHost = ""
  try {
    const url = new URL(input.origin)
    if (url.protocol !== "https:" && url.protocol !== "http:") return false
    originHost = url.host.toLowerCase()
  } catch {
    return false
  }
  const forwarded = input.forwardedHost?.split(",")[0]?.trim().toLowerCase() ?? ""
  const expected = forwarded || input.host?.toLowerCase() || ""
  return expected.length > 0 && originHost === expected
}

function casaCookieSecure(env: Record<string, string | undefined> = process.env) {
  return env.NODE_ENV === "production" && !env.FIREBASE_AUTH_EMULATOR_HOST
}

export {
  casaCookieSecure,
  casaRequestHeader,
  casaRequestIsTrusted,
  casaRequestValue,
  casaSessionCookieName,
  casaSessionHandleCookieName,
  casaSessionIsExpired,
  casaSessionMaxAgeMs,
}
