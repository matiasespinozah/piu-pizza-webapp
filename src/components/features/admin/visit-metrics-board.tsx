import { averageStaySeconds } from "@/lib/metrics/carta-visit"
import { averagePerDay } from "@/lib/metrics/period"
import type { VisitCounters } from "@/lib/metrics/visit"
import { Heading, Text } from "@/components/ui/typography"

function clock(seconds: number) {
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-olive-line bg-surface-raised px-4 py-4">
      <dt className="text-sm text-olive-muted">{label}</dt>
      <dd className="font-heading text-3xl font-extrabold text-olive">{value}</dd>
      {hint ? <dd className="mt-1 text-xs text-olive-muted">{hint}</dd> : null}
    </div>
  )
}

function stay(opens: number, seconds: number) {
  return opens > 0 ? clock(averageStaySeconds(opens, seconds)) : "0 s"
}

function countFigure(total: number, daysInPeriod: number, period: "day" | "week" | "month") {
  if (period === "day" || daysInPeriod <= 1) return { value: String(total), hint: undefined as string | undefined }
  const avg = averagePerDay(total, daysInPeriod)
  return { value: String(total), hint: `Prom. ${avg} / día` }
}

function VisitMetricsBoard({
  totals,
  ready,
  daysInPeriod,
  period,
}: {
  totals: VisitCounters
  ready: boolean
  daysInPeriod: number
  period: "day" | "week" | "month"
}) {
  const home = countFigure(totals.homeOpens, daysInPeriod, period)
  const carta = countFigure(totals.cartaOpens, daysInPeriod, period)
  const reservation = countFigure(totals.reservationOpens, daysInPeriod, period)
  const savedSamples = totals.reservationSavedSamples

  return (
    <>
      {!ready ? (
        <p className="rounded-xl bg-olive-hover px-4 py-3 text-base">En este entorno la medición no escribe en Firestore.</p>
      ) : null}

      <section className="flex flex-col gap-3">
        <Heading as="h2" size="h4">
          Inicio del restaurante
        </Heading>
        <Text size="sm" tone="muted">
          Solo `/restaurante`, no el selector de experiencias.
        </Text>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Figure label="Visitas" value={home.value} hint={home.hint} />
          <Figure label="Tiempo visible" value={clock(totals.homeSeconds)} />
          <Figure label="Tiempo medio" value={stay(totals.homeOpens, totals.homeSeconds)} />
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <Heading as="h2" size="h4">
          Carta
        </Heading>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Figure label="Visitas" value={carta.value} hint={carta.hint} />
          <Figure label="Tiempo visible" value={clock(totals.cartaSeconds)} />
          <Figure label="Tiempo medio" value={stay(totals.cartaOpens, totals.cartaSeconds)} />
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <Heading as="h2" size="h4">
          Reservas
        </Heading>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Figure label="Entraron" value={reservation.value} hint={reservation.hint} />
          <Figure
            label="Llegaron a Tus datos"
            value={String(totals.reservationReached)}
            hint={period !== "day" && daysInPeriod > 1 ? `Prom. ${averagePerDay(totals.reservationReached, daysInPeriod)} / día` : undefined}
          />
          <Figure
            label="Reservaron"
            value={String(totals.reservationSaved)}
            hint={period !== "day" && daysInPeriod > 1 ? `Prom. ${averagePerDay(totals.reservationSaved, daysInPeriod)} / día` : undefined}
          />
          <Figure label="Tiempo medio en la página" value={stay(totals.reservationOpens, totals.reservationSeconds)} />
          <Figure
            label="Tiempo medio hasta enviar"
            value={savedSamples > 0 ? clock(averageStaySeconds(savedSamples, totals.reservationSavedSeconds)) : "0 s"}
          />
        </dl>
      </section>

      <Text size="sm" tone="muted">
        Una visita cuenta cuando la página estuvo al frente al menos un segundo. El tiempo es el rato en que la pestaña estuvo visible. Cada visita escribe una sola vez, al salir. Reservaron se suma en el servidor solo si la solicitud quedó guardada. En semana y mes los totales suman cada día del período; los promedios por día dividen entre los días del rango (hasta hoy en Chile).
      </Text>
    </>
  )
}

export { VisitMetricsBoard }