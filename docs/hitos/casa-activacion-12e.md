# Hito 12E — Casa PIÙ pública

El código deja Casa abierta (`PIU_CASA_PUBLIC`), reservas y seguimiento activos, entrada desde Experiencias y correos Casa cableados en `apphosting.yaml`. **Producción no cambia hasta merge a `main` y redeploy autorizado.** Restaurant no se modifica: `PIU_RESERVATION_EMAILS` sigue sin definir y `PIU_MAINTENANCE_DEPLOY_LOCK` sigue `off`.

## Operativo solo después del deploy

| Pieza | En el repo | En vivo hoy |
|---|---|---|
| `/casa`, carta, reservas públicas | Sí | No, hasta deploy |
| Experiencias → `/casa` | Sí | No, hasta deploy |
| Escrituras y seguimiento | Flags `on` | No, hasta deploy |
| Configuración del propietario | `/casa-admin/configuracion` | El motor rechaza altas sin capacidad y horarios válidos |
| Correos | Flags y secretos referenciados | Fallan el deploy si los secretos no existen |
| Excel Casa / históricos | Función lista, carpetas vacías | No genera esos archivos |

## Secretos

`RESEND_API_KEY` ya existía (24 nov 2026) y no se rotó. Se crearon `PIU_CASA_RESERVATION_MAIL_SECRET` y `PIU_CASA_NOTICES_CRON_SECRET`, con `secretAccessor` para `firebase-app-hosting-compute@` y la cuenta compute por defecto, igual que Resend. Los valores no están en Git.

Los cron `casa-reservation-mail` (cada 5 min) y `casa-reservation-reminders` (cada 10 min) están **PAUSADOS** en `us-central1`. No se habilitan hasta el deploy autorizado.

- Corte de cola: `PIU_CASA_RESERVATION_EMAILS_SINCE=2026-12-07T22:50:00.000Z`. Tareas anteriores quedan `skipped`.
- Remitente: `Casa Più <reservas@piupizzas.cl>`.

### Crons (Cloud Scheduler, `us-central1`, Bearer del secreto)

| Trabajo | URL | Secreto |
|---|---|---|
| Envío | `POST https://piupizzas.cl/admin/casa/reservations/mail` | `PIU_CASA_RESERVATION_MAIL_SECRET` |
| Recordatorios (solo encola) | `POST https://piupizzas.cl/api/casa/reminders` | `PIU_CASA_NOTICES_CRON_SECRET` |

Cabecera: `Authorization: Bearer <secreto>`. No disparar estos jobs contra clientes reales hasta confirmar una reserva de prueba del propietario.

## Respaldos Excel

La función `reservationBackup` ya distingue cuatro archivos. `PIU_Respaldo_Reservas.xlsx` sigue en la unidad `0AOGhjSyhqHexUk9PVA`.

IDs en el código, sin cambiar la función en ejecución:

- Histórico Restaurant: `1QxmigwU1laUwbBtuPBUqK8pxjTWf5RlC`
- Casa (operativo e histórico en la misma carpeta): `1J-dpcUZXvxnNmYtmc5C76e-9nxrhBEMc`
- Operativo Restaurant: `0AOGhjSyhqHexUk9PVA` (sin cambios)

El token de `gcloud` no tiene alcance de Drive y la cuenta activa no puede suplantar a `piu-respaldo-reservas@`, así que el nombre de cada carpeta y su ACL no se pudieron leer desde aquí. Falta, en el deploy autorizado de la función:

1. En Drive, con la cuenta `piu-respaldo-reservas@piu-pizza-cl.iam.gserviceaccount.com` como editor:
   - carpeta del histórico Restaurant;
   - carpeta de Casa (operativo `Reservas_Casa_PIU.xlsx` e histórico `Historico_Casa_PIU.xlsx` en el mismo parent).
2. Copiar el id de cada carpeta (segmento de la URL después de `/folders/`).
3. En la función (Firebase console → Functions → `reservationBackup` → variables), definir:
   - `PIU_BACKUP_RESTAURANT_HISTORICAL_FOLDER_ID`
   - `PIU_BACKUP_CASA_FOLDER_ID`
4. Redeploy de **solo** la función cuando autorices. Vacío = ese archivo no se genera. No cambia el operativo de Restaurant.

## Personal Casa

Las membresías viven en `branches/casa-piu`. Un rol de Casa no abre el panel de Restaurant. Altas desde `/casa-admin/personal`.

## Qué no se hizo

- No se inventaron IDs de Drive ni claves Resend.
- No se enviaron correos de prueba a clientes.
- No se fusionó `main` ni se desplegó.
