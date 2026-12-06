const sharedBackupDriveId = "0AOGhjSyhqHexUk9PVA"
const restaurantBackupFileName = "PIU_Respaldo_Reservas.xlsx"

const operationalFile = {
  restaurant: restaurantBackupFileName,
  casa: "Reservas_Casa_PIU.xlsx",
} as const

const backupFolders = {
  restaurantOperational: { id: sharedBackupDriveId, file: restaurantBackupFileName },
  restaurantHistorical: { id: "", file: "Historico_Restaurant_PIU.xlsx" },
  casaOperational: { id: "", file: "Reservas_Casa_PIU.xlsx" },
  casaHistorical: { id: "", file: "Historico_Casa_PIU.xlsx" },
} as const

const historicalFile = {
  restaurant: "Historico_Restaurant_PIU.xlsx",
  casa: "Historico_Casa_PIU.xlsx",
} as const

export { backupFolders, historicalFile, operationalFile, restaurantBackupFileName, sharedBackupDriveId }