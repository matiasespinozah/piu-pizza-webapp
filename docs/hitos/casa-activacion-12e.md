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

Esos IDs son el valor por defecto del próximo deploy de `reservationBackup`. La función que está corriendo sigue con las variables vacías, así que los tres archivos nuevos no se generan todavía. Un fallo de histórico o de Casa no corta el Excel operativo: solo se relanza la función si falla `PIU_Respaldo_Reservas.xlsx`.

No se pudo leer el nombre ni la ACL de las carpetas: el token de `gcloud` no tiene alcance de Drive y `martin@espinozah.cl` no puede suplantar a `piu-respaldo-reservas@`.

## Personal Casa

Las membresías viven en `branches/casa-piu`. Un rol de Casa no abre el panel de Restaurant. Altas desde `/casa-admin/personal`.

## Qué no se hizo

- No se inventaron IDs de Drive ni claves Resend.
- No se enviaron correos de prueba a clientes.
- No se fusionó `main` ni se desplegó.
