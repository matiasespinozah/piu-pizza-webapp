"use client"

import { createContext, useContext, type ReactNode } from "react"

import { adminRequestHeader, adminRequestValue } from "@/lib/auth/session-policy"
import { trackingHref } from "@/lib/reservations/tracking-link"

type ReservationStaffClient = {
  createPath: string
  itemPath: (id: string) => string
  requestHeader: string
  requestValue: string
  reservasPath: string
  trackingPath: (token: string) => string
  hideZone: boolean
  venueName: string
}

const restaurantReservationStaffClient: ReservationStaffClient = {
  createPath: "/api/admin/reservations",
  itemPath: (id) => `/api/admin/reservations/${id}`,
  requestHeader: adminRequestHeader,
  requestValue: adminRequestValue,
  reservasPath: "/admin/reservas",
  trackingPath: trackingHref,
  hideZone: false,
  venueName: "PIÙ",
}

const ReservationStaffClientContext = createContext<ReservationStaffClient>(restaurantReservationStaffClient)

function useReservationStaffClient() {
  return useContext(ReservationStaffClientContext)
}

function ReservationStaffClientProvider({
  value,
  children,
}: {
  value: ReservationStaffClient
  children: ReactNode
}) {
  return <ReservationStaffClientContext.Provider value={value}>{children}</ReservationStaffClientContext.Provider>
}

function staffJsonHeaders(client: ReservationStaffClient) {
  return { "content-type": "application/json", [client.requestHeader]: client.requestValue }
}

export { ReservationStaffClientProvider, restaurantReservationStaffClient, staffJsonHeaders, useReservationStaffClient }
export type { ReservationStaffClient }
