import type { ReservationStatus } from "@/lib/reservations/types"

const staffActions = ["confirm", "reject", "propose", "reschedule", "cancel", "restore", "arrive", "complete", "note", "assign"] as const

type StaffAction = (typeof staffActions)[number]

type CancelledBy = "staff" | "customer"

const restorableStatuses = ["pending", "confirmed", "reschedule_requested", "arrived"] as const

type RestorableStatus = (typeof restorableStatuses)[number]

const customerCancellableStatuses = ["pending", "confirmed", "reschedule_requested"] as const

const allowedFrom: Record<StaffAction, readonly ReservationStatus[]> = {
  confirm: ["pending", "reschedule_requested", "rejected"],
  reject: ["pending", "reschedule_requested"],
  propose: ["pending", "confirmed", "reschedule_requested"],
  reschedule: ["pending", "confirmed", "reschedule_requested", "rejected"],
  cancel: ["pending", "confirmed", "reschedule_requested", "arrived"],
  restore: ["cancelled"],
  arrive: ["confirmed"],
  complete: ["arrived"],
  note: ["pending", "confirmed", "reschedule_requested", "arrived", "rejected", "cancelled", "completed"],
  assign: ["pending", "confirmed", "reschedule_requested", "arrived", "rejected"],
}

const nextStatus: Record<StaffAction, ReservationStatus> = {
  confirm: "confirmed",
  reject: "rejected",
  propose: "reschedule_requested",
  reschedule: "pending",
  cancel: "cancelled",
  restore: "pending",
  arrive: "arrived",
  complete: "completed",
  note: "pending",
  assign: "pending",
}

function canTransition(from: ReservationStatus, action: StaffAction) {
  return allowedFrom[action].includes(from)
}

function canCustomerCancel(status: ReservationStatus) {
  return (customerCancellableStatuses as readonly string[]).includes(status)
}

function asRestorableStatus(value: unknown): RestorableStatus | null {
  return typeof value === "string" && (restorableStatuses as readonly string[]).includes(value) ? (value as RestorableStatus) : null
}

function asCancelledBy(value: unknown): CancelledBy | null {
  return value === "staff" || value === "customer" ? value : null
}

function restoreTarget(cancelledFromStatus: unknown, confirmedAt: unknown): RestorableStatus {
  return asRestorableStatus(cancelledFromStatus) ?? (confirmedAt ? "confirmed" : "pending")
}

function holdsCapacity(status: ReservationStatus) {
  return status === "confirmed" || status === "arrived"
}

export {
  asCancelledBy,
  asRestorableStatus,
  canCustomerCancel,
  canTransition,
  customerCancellableStatuses,
  holdsCapacity,
  nextStatus,
  restoreTarget,
  staffActions,
}
export type { CancelledBy, RestorableStatus, StaffAction }
