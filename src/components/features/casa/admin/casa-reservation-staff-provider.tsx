"use client"

import type { ReactNode } from "react"

import {
  ReservationStaffClientProvider,
  type ReservationStaffClient,
} from "@/components/features/admin/reservations/reservation-staff-client"
import { casaTrackingHref } from "@/lib/casa/reservations/tracking-link"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

const casaReservationStaffClient: ReservationStaffClient = {
  createPath: "/api/casa/admin/reservations",
  itemPath: (id) => `/api/casa/admin/reservations/${id}`,
  requestHeader: casaRequestHeader,
  requestValue: casaRequestValue,
  reservasPath: "/casa-admin/reservas",
  trackingPath: casaTrackingHref,
  hideZone: true,
  venueName: "Casa PIÙ",
}

function CasaReservationStaffProvider({ children }: { children: ReactNode }) {
  return <ReservationStaffClientProvider value={casaReservationStaffClient}>{children}</ReservationStaffClientProvider>
}

export { CasaReservationStaffProvider }
