import type { ReactNode } from "react"
import Link from "next/link"
import { ChevronRight, MapPin, Users } from "lucide-react"
import { cn } from "cn"

import { ReservationStatusBadge } from "@/components/features/reservations/reservation-status-badge"
import { shortDate } from "@/components/features/admin/reservations/reservation-admin-ui"
import { statusTone, type StatusTone } from "@/lib/reservations/status-tone"
import type { ReservationListItem } from "@/lib/reservations/views"
import { statusLabel } from "@/lib/reservations/views"

const toneBar: Record<StatusTone, string> = {
  waiting: "bg-status-waiting-solid",
  good: "bg-status-good-solid",
  done: "bg-status-done-solid",
  rejected: "bg-status-closed",
  neutral: "bg-olive-soft",
}

function CasaReservationListCard({
  item,
  href,
  selected,
  zoneLabel,
  actions,
}: {
  item: ReservationListItem
  href: string
  selected: boolean
  zoneLabel?: string
  actions?: ReactNode
}) {
  const tone = statusTone[item.status]
  return (
    <article className={cn("admin-card relative overflow-hidden", selected && "ring-2 ring-olive")}>
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", toneBar[tone])} />
      <Link
        href={href}
        aria-current={selected ? "true" : undefined}
        className="flex items-stretch gap-3 p-3 pl-4 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-cream py-2 text-center">
          <span className="font-heading text-lg leading-none font-extrabold text-olive">{item.preferredTime}</span>
          <span className="mt-1 text-[0.6875rem] leading-tight text-olive-muted capitalize">{shortDate(item.date)}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 font-heading text-base leading-tight font-bold text-olive">{item.customerName}</span>
            <ReservationStatusBadge status={item.status} label={statusLabel[item.status]} />
          </span>
          {item.customerEmail ? <span className="truncate text-xs text-olive-muted">{item.customerEmail}</span> : null}
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-olive-strong">
            <span className="inline-flex items-center gap-1">
              <Users aria-hidden className="size-3.5 text-olive-muted" />
              {item.partySize}
            </span>
            {zoneLabel ? (
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden className="size-3.5 text-olive-muted" />
                {zoneLabel}
              </span>
            ) : null}
            <span className="font-label text-xs text-olive-muted">{item.referenceCode}</span>
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 self-center text-olive-soft" />
      </Link>
      {actions ? <div className="border-t border-olive-line px-3 py-2">{actions}</div> : null}
    </article>
  )
}

export { CasaReservationListCard }