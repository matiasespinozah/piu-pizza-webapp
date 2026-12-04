import "server-only"

import { sweepCasaReminders } from "@/server/casa/notifications/outbox"

/** Barrido de recordatorios sin depender de que un administrador abra avisos. */
async function runCasaRemindersJob(now = new Date()) {
  return sweepCasaReminders(now)
}

export { runCasaRemindersJob }