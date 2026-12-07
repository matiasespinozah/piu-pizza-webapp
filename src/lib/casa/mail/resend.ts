class CasaMailDeliveryError extends Error {
  readonly unknown: boolean

  constructor(unknown: boolean) {
    super(unknown ? "unknown" : "provider")
    this.unknown = unknown
  }
}

type CasaMailTransport = (message: {
  to: string
  subject: string
  html: string | null
  text: string
  idempotencyKey: string
}) => Promise<{ id: string }>

const defaultFrom = "Casa Più <reservas@piupizzas.cl>"

function casaResendTransport(env: Record<string, string | undefined>): CasaMailTransport {
  const from = env.PIU_CASA_RESERVATION_EMAIL_FROM?.trim() || defaultFrom
  return async (message) => {
    let response: Response
    const body: Record<string, unknown> = {
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }
    if (message.html) body.html = message.html
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": message.idempotencyKey,
        },
        body: JSON.stringify(body),
      })
    } catch {
      throw new CasaMailDeliveryError(true)
    }
    if (!response.ok) throw new CasaMailDeliveryError(false)
    const parsed = (await response.json()) as { id?: unknown }
    if (typeof parsed.id !== "string" || !parsed.id) throw new CasaMailDeliveryError(false)
    return { id: parsed.id }
  }
}

function casaMailLinks(env: Record<string, string | undefined>) {
  const origin = (env.PIU_PUBLIC_SITE_URL || "https://piupizzas.cl").replace(/\/$/, "")
  return {
    origin,
    siteUrl: `${origin}/casa`,
    logoUrl: `${origin}/logos/logopiu.png`,
    trackingUrl: `${origin}/casa/reservas/estado`,
  }
}

export { CasaMailDeliveryError, casaMailLinks, casaResendTransport }
export type { CasaMailTransport }