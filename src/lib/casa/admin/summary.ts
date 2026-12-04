import type { CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"

function casaReservationSummary(items: readonly CasaReservationItem[], today: string) {
  const confirmedToday = items.filter((item) => item.date === today && item.status === "confirmed").length
  const pending = items.filter((item) => item.status === "pending" || item.status === "reschedule_requested").length
  const upcoming = items.filter((item) => item.status === "confirmed" && item.date >= today).length
  const attention = items.filter((item) => item.status === "pending" || item.status === "reschedule_requested").length
  return { confirmedToday, pending, upcoming, attention }
}

export { casaReservationSummary }