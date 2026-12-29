import { casaPublicSiteEnabled } from "@/lib/casa/preview"

const casaPublicClosedHeaders = { "Cache-Control": "no-store" } as const

/** Las APIs públicas de Casa no atienden si el sitio público está apagado. El panel y el cron no pasan por aquí. */
function casaPublicClosedResponse() {
  if (casaPublicSiteEnabled()) return null
  return Response.json(
    { ok: false, message: "Casa PIÙ no está disponible." },
    { status: 503, headers: casaPublicClosedHeaders },
  )
}

export { casaPublicClosedResponse }
