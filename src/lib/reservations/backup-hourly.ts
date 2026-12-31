import { assertCasaDataTarget, casaPeriodicBackupEnabled } from "@/lib/casa/target"
import { backupFolders, syncVenueArchive, type ArchiveLock, type ArchiveRead, type ArchiveSync } from "@/lib/reservations/backup-archive"
import { runReservationDriveBackup, type BackupDrive, type BackupLog } from "@/lib/reservations/backup-drive"
import type { BackupDatabase } from "@/lib/reservations/backup-source"

type ArchiveTarget = {
  folderId: string
  drive: BackupDrive
  read: () => Promise<ArchiveRead>
  lock: ArchiveLock
  historicalLock?: ArchiveLock
}

type HourlyBackup = {
  operational: Awaited<ReturnType<typeof runReservationDriveBackup>>
  restaurantHistory: ArchiveSync
  casa: ArchiveSync
}

const pending: ArchiveSync = { ok: false, alert: "folder_pending", operational: null, historical: null, updatedAt: null }

async function runHourlyBackups(input: {
  db: BackupDatabase
  drive: BackupDrive
  now?: Date
  log?: BackupLog
  restaurantHistory?: ArchiveTarget
  casa?: ArchiveTarget
}): Promise<HourlyBackup> {
  const operational = await runReservationDriveBackup(input.db, input.drive, input.now, input.log)
  const restaurantHistory = await runHistoricalTarget(input.restaurantHistory, "restaurant", input.now)
  const casa = await runCasaTarget(input.casa, input.now)
  return { operational, restaurantHistory, casa }
}

async function runHistoricalTarget(target: ArchiveTarget | undefined, venue: "restaurant" | "casa", now?: Date): Promise<ArchiveSync> {
  if (!target?.folderId) return pending
  try {
    return await syncVenueArchive({
    venue,
    read: target.read,
    drive: target.drive,
    now,
    lock: target.lock,
    historicalLock: target.historicalLock ?? target.lock,
    operational: false,
    historical: true,
  })
  } catch {
    return { ok: false, alert: "read_failed", operational: null, historical: null, updatedAt: null }
  }
}

async function runCasaTarget(target: ArchiveTarget | undefined, now?: Date): Promise<ArchiveSync> {
  if (!casaPeriodicBackupEnabled()) {
    return { ok: false, alert: "casa_closed", operational: null, historical: null, updatedAt: null }
  }
  if (!target?.folderId) return pending
  try {
    assertCasaDataTarget()
  } catch {
    return { ok: false, alert: "casa_closed", operational: null, historical: null, updatedAt: null }
  }
  try {
    return await syncVenueArchive({
    venue: "casa",
    read: target.read,
    drive: target.drive,
    now,
    lock: target.lock,
    historicalLock: target.historicalLock ?? target.lock,
    operational: true,
    historical: true,
  })
  } catch {
    return { ok: false, alert: "read_failed", operational: null, historical: null, updatedAt: null }
  }
}

export { backupFolders, runHourlyBackups }
export type { HourlyBackup }
