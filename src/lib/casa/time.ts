const casaTimeZone = "America/Santiago"

const casaWeekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const

type CasaWeekday = (typeof casaWeekdays)[number]

const weekdayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const

/**
 * 16:00 UTC cae de mañana o de tarde en Chile, en el mismo día civil,
 * tanto con UTC−3 (verano) como con UTC−4 (invierno). No hay un desfase fijo.
 */
function instantForCivilDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day, 16, 0, 0))
}

function santiagoParts(instant: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: casaTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(instant)
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  const hour = Number(value("hour"))
  return {
    iso: `${value("year")}-${value("month")}-${value("day")}`,
    minutes: (hour === 24 ? 0 : hour) * 60 + Number(value("minute")),
    weekday: value("weekday"),
  }
}

function casaWeekdayOf(isoDate: string): CasaWeekday {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: casaTimeZone,
    weekday: "short",
  }).format(instantForCivilDate(isoDate))
  const index = weekdayLabels.indexOf(label as (typeof weekdayLabels)[number])
  return casaWeekdays[index] ?? "sun"
}

function clockToMinutes(clock: string) {
  const [hour, minute] = clock.split(":").map(Number)
  return hour * 60 + minute
}

export { casaTimeZone, casaWeekdayOf, casaWeekdays, clockToMinutes, instantForCivilDate, santiagoParts }
export type { CasaWeekday }
