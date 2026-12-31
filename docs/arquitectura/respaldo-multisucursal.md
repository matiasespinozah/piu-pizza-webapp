# Respaldos Excel multisucursal

Corrida horaria (`reservationBackup`, Cloud Functions, `America/Santiago`). **No toca App Hosting.**

## Archivos en Drive

| Archivo | Establecimiento | Rol |
|---|---|---|
| `PIU_Respaldo_Reservas.xlsx` | Restaurant | Operativo (sin cambios respecto al Hito 10). Hojas Hoy, Mañana, Pendientes. |
| `Historico_Restaurant_PIU.xlsx` | Restaurant | Histórico acumulativo (todos los estados). |
| `Reservas_Casa_PIU.xlsx` | Casa PIÙ | Operativo (+ Historial reciente en hoja extra). |
| `Historico_Casa_PIU.xlsx` | Casa PIÙ | Histórico acumulativo. |

Carpeta operativa Restaurant: `0AOGhjSyhqHexUk9PVA` (`backupFolders.restaurantOperational`). Histórico Restaurant: `1QxmigwU1laUwbBtuPBUqK8pxjTWf5RlC`. Casa (operativo e histórico): `1J-dpcUZXvxnNmYtmc5C76e-9nxrhBEMc`. La función en ejecución no los usa hasta el deploy autorizado.

## Reglas

- **Operativo:** objetivo 200 filas entre hoy, mañana, pendientes e historial reciente; **hoy y mañana siempre entran** aunque superen 200.
- **Histórico:** merge por `id` con `updatedAt`; no se pierden filas si el documento desaparece de Firestore.
- **Aislamiento:** lecturas Firestore separadas (`reservations` vs `branches/casa-piu/reservations`); drives distintos por carpeta cuando se configuren.
- **Fallos:** si falla un archivo, los demás siguen; `publishReservationWorkbook` conserva `.anterior.xlsx` antes de actualizar.
- **Casa en producción:** el barrido Casa solo corre si la función tiene `PIU_CASA_PRODUCTION=on`. Esa variable es de Cloud Functions, no de App Hosting. Si está apagada, alerta `casa_closed` y no lee `branches/casa-piu/reservations`. Los Excel del Restaurant no dependen de esa bandera.

## Panel

- **Respaldo** (operativo): personal con acceso a reservas / `backups.read`.
- **Histórico:** solo propietario (`superadmin` en Restaurant, `globalOwner` en Casa). El enlace aparece cuando la carpeta Drive tiene `id` en `backupFolders`.

## Variables (función, sin activar en prod todavía)

| Variable | Uso |
|---|---|
| `PIU_BACKUP_RESTAURANT_HISTORICAL_FOLDER_ID` | Carpeta del histórico Restaurant. Vacío = no genera histórico. |
| `PIU_BACKUP_CASA_FOLDER_ID` | Carpeta operativo + histórico Casa (mismo parent; nombres de archivo distintos). Vacío = no genera Casa. |

La cuenta de servicio sigue siendo `piu-respaldo-reservas@piu-pizza-cl.iam.gserviceaccount.com`.

## Pruebas

- `pnpm test` incluye `tests/reservation-backup-archive.test.mjs` y los tests de Drive/workbook existentes.
- `pnpm test:backup:hourly` corre `tests/reservation-hourly.emulator.test.mjs` contra el emulador de Firestore.