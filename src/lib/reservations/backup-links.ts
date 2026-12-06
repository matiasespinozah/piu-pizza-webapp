import { backupFolders, sharedBackupDriveId } from "@/lib/reservations/backup-folders"

function backupFolderHref(folderId: string | undefined) {
  const id = folderId?.trim()
  if (!id) return null
  return `https://drive.google.com/drive/folders/${id}`
}

const restaurantOperationalBackupHref = backupFolderHref(backupFolders.restaurantOperational.id) ?? backupFolderHref(sharedBackupDriveId)
const restaurantHistoricalBackupHref = backupFolderHref(backupFolders.restaurantHistorical.id)
const casaOperationalBackupHref = backupFolderHref(backupFolders.casaOperational.id)
const casaHistoricalBackupHref = backupFolderHref(backupFolders.casaHistorical.id)

export {
  backupFolderHref,
  casaHistoricalBackupHref,
  casaOperationalBackupHref,
  restaurantHistoricalBackupHref,
  restaurantOperationalBackupHref,
}