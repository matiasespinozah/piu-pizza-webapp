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

## Secretos (crear antes de desplegar a main)

Consola Firebase → App Hosting → backend `piu-pizza-webapp` → Secretos, o CLI:

```bash
firebase apphosting:secrets:set RESEND_API_KEY --project piu-pizza-cl
firebase apphosting:secrets:set PIU_CASA_RESERVATION_MAIL_SECRET --project piu-pizza-cl
firebase apphosting:secrets:set PIU_CASA_NOTICES_CRON_SECRET --project piu-pizza-cl
```

- `RESEND_API_KEY`: clave del panel Resend (dominio `piupizzas.cl` verificado). No pegarla en Git.
- Los dos secretos Casa: cadenas aleatorias de al menos 16 caracteres (generarlas localmente; no reutilizar las de Restaurant).
- Corte de cola: `PIU_CASA_RESERVATION_EMAILS_SINCE=2026-12-08T03:00:00.000Z` (00:00 del 8 dic en Chile). Tareas anteriores quedan `skipped`.
- Remitente: `Casa Più <reservas@piupizzas.cl>`.

### Crons (Cloud Scheduler, `us-central1`, Bearer del secreto)

| Trabajo | URL | Secreto |
|---|---|---|
| Envío | `POST https://piupizzas.cl/admin/casa/reservations/mail` | `PIU_CASA_RESERVATION_MAIL_SECRET` |
| Recordatorios (solo encola) | `POST https://piupizzas.cl/api/casa/reminders` | `PIU_CASA_NOTICES_CRON_SECRET` |

Cabecera: `Authorization: Bearer <secreto>`. No disparar estos jobs contra clientes reales hasta confirmar una reserva de prueba del propietario.

## Respaldos Excel

La función `reservationBackup` ya distingue cuatro archivos. `PIU_Respaldo_Reservas.xlsx` sigue en la unidad `0AOGhjSyhqHexUk9PVA`.

Faltan IDs reales de carpeta (no están en el repo a propósito):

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
