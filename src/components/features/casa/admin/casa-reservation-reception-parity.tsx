"use client"

import { ReservationReception } from "@/components/features/admin/reservations/reservation-reception"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import type { DayOverride } from "@/lib/reservations/day-policy"
import type { OperationRules } from "@/lib/reservations/operations"

const tablesTransport = {
  apiPath: "/api/casa/admin/tables",
  headerName: casaRequestHeader,
  headerValue: casaRequestValue,
}

function CasaReservationReceptionParity({
  rules,
  date,
  day,
  confirmedCount,
}: {
  rules: OperationRules
  date: string
  day: DayOverride
  confirmedCount: number
}) {
  return (
    <ReservationReception
      rules={rules}
      date={date}
      day={day}
      confirmedCount={confirmedCount}
      reservasHref="/casa-admin/reservas"
      tablesTransport={tablesTransport}
    />
  )
}

export { CasaReservationReceptionParity }