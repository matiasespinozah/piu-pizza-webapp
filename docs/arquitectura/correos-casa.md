# Correos de reserva — Casa PIÙ

Cola y envío **independientes** de Restaurant: solo `branches/casa-piu/reservationMail`. Restaurant sigue en `reservationMail` de la raíz y no se toca desde este flujo.

## Interruptores (apagados por defecto)

| Variable | Uso |
|---|---|
| `PIU_CASA_RESERVATION_EMAILS` | Debe ser `on` para intentar Resend. Cualquier otro valor deja la tarea en `queued` (`held`). |
| `RESEND_API_KEY` | Misma API de Resend que Restaurant (Secret Manager). El código de Casa solo la **lee**; no altera la config de Restaurant. |
| `PIU_CASA_RESERVATION_EMAIL_FROM` | Remitente (por defecto `Casa Più <reservas@piupizzas.cl>`). |
| `PIU_CASA_RESERVATION_EMAILS_SINCE` | ISO. Tareas creadas **antes** de ese instante se marcan `skipped` (`before_activation`). El barrido no drena sin esta fecha. |
| `PIU_CASA_RESERVATION_MAIL_SECRET` | Bearer ≥16 caracteres para `POST /admin/casa/reservations/mail`. |

## Emulador

Si `FIRESTORE_EMULATOR_HOST` o `FIREBASE_AUTH_EMULATOR_HOST` apuntan a loopback, el modo queda `emulator_blocked`: **nunca** se llama a Resend, aunque el interruptor esté en `on`.

## Idempotencia por evento

Documento: `{reservationId}_{kind}_r{revision}` (ej. `abc_confirmed_r3`). Misma revisión → un solo envío (`duplicate` si ya `sent`). Tras cambiar la reserva y subir `revision`, puede salir un correo nuevo legítimo.

Invitaciones de personal: prefijo `invitation_` + hash (separado de reservas).

## Tipos y plantillas

`received`, `confirmed`, `rejected`, `cancelled`, `proposal`, `reminder` usan `src/lib/casa/mail/render.ts`. Enlaces y WhatsApp son **solo Casa** (`/casa`, `/casa/reservas/estado`, `56927214013`). No hay envío automático de WhatsApp al cliente.

## Barridos (dos cron distintos)

| Ruta | Secreto | Qué hace |
|---|---|---|
| `POST /api/casa/reminders` | `PIU_CASA_NOTICES_CRON_SECRET` | Detecta confirmadas en ventana de 30 min y **encola** correos `reminder` (misma outbox). |
| `POST /admin/casa/reservations/mail` | `PIU_CASA_RESERVATION_MAIL_SECRET` | **Envía** la cola (`queued`/`failed`) vía Resend cuando el interruptor y `PIU_CASA_RESERVATION_EMAILS_SINCE` lo permiten. |

El barrido de correo **no** dispara recordatorios; hacen falta ambos jobs programados. Lease en `branches/casa-piu/system/mailSweep` evita ejecuciones simultáneas del envío.

## Activar en staging (checklist)

1. Dominio verificado en Resend (si aún no).
2. `RESEND_API_KEY` en Secret Manager del backend (sin commitear).
3. Definir `PIU_CASA_RESERVATION_EMAILS_SINCE`.
4. Definir `PIU_CASA_RESERVATION_MAIL_SECRET` y programar el cron contra `/admin/casa/reservations/mail`.
5. Probar con `PIU_CASA_RESERVATION_EMAILS=on` en un entorno **sin** emulador.
6. Casa pública sigue cerrada (`PIU_CASA_PUBLIC` sin activar).