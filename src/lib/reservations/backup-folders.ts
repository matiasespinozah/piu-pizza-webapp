const sharedBackupDriveId = "0AOGhjSyhqHexUk9PVA"
const restaurantBackupFileName = "PIU_Respaldo_Reservas.xlsx"

const operationalFile = {
  restaurant: restaurantBackupFileName,
  casa: "Reservas_Casa_PIU.xlsx",
} as const

const restaurantHistoricalFolderId = "1QxmigwU1laUwbBtuPBUqK8pxjTWf5RlC"
const casaBackupFolderId = "1J-dpcUZXvxnNmYtmc5C76e-9nxrhBEMc"

const backupFolders = {
  restaurantOperational: { id: sharedBackupDriveId, file: restaurantBackupFileName },
  restaurantHistorical: { id: restaurantHistoricalFolderId, file: "Historico_Restaurant_PIU.xlsx" },
  casaOperational: { id: casaBackupFolderId, file: "Reservas_Casa_PIU.xlsx" },
  casaHistorical: { id: casaBackupFolderId, file: "Historico_Casa_PIU.xlsx" },
} as const

const historicalFile = {
  restaurant: "Historico_Restaurant_PIU.xlsx",
  casa: "Historico_Casa_PIU.xlsx",
} as const

export { backupFolders, historicalFile, operationalFile, restaurantBackupFileName, sharedBackupDriveId }