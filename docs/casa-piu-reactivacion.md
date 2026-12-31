# Reactivación y resguardo de Casa PIÙ

Casa PIÙ queda apagada en el código de esta rama. El Restaurant no cambia. Cuentas, documentos, fotos y historial de Casa se conservan. **Producción no cambia hasta un merge a `main`, un deploy autorizado y, si aplica, publicar reglas o funciones.**

Este documento explica cómo volver a encender Casa y cómo hacer el respaldo final **antes** de un cierre definitivo. Ese respaldo no se ejecuta sin autorización. El checklist de publicación del cierre está en [`casa-piu-cierre-despliegue.md`](./casa-piu-cierre-despliegue.md).

## Estado actual (apagado)

| Pieza | Interruptor | Efecto |
|---|---|---|
| Sitio público | `PIU_CASA_PUBLIC=off` y `PIU_CASA_PRODUCTION=off` | `/casa` y APIs públicas redirigen o responden 503 |
| Panel | `PIU_CASA_PRODUCTION=off` | `/casa-admin`, `/admin/casa` y APIs admin responden cierre / 404 |
| Escrituras de reservas | `PIU_CASA_RESERVATIONS_WRITES=off` | No hay altas ni cambios de cupo Casa |
| Seguimiento | `PIU_CASA_RESERVATION_STATUS=off` | `/casa/reservas/estado` y cancelación pública no consultan |
| Correos | `PIU_CASA_RESERVATION_EMAILS=off` | No se llama a Resend por Casa |
| Recordatorios | ruta `/api/casa/reminders` | 404 si Casa admin o preview están apagados; no lee reservas |
| Barrido de correo | `POST /admin/casa/reservations/mail` | 404 si `PIU_CASA_PRODUCTION` no es `on`; no toma el lease ni lee la cola |
| Visitas | `/api/casa/visitas` | 204 sin escribir si la preview está apagada |
| Respaldo horario | Cloud Function `reservationBackup` | Omite Casa si la **función** no tiene `PIU_CASA_PRODUCTION=on`. Restaurant sigue |
| Fotos Storage | `storage.rules` → `casa-products/` | Lectura pública `false`. Archivos intactos |
| Fotos en `public/` | middleware | 404 para PNG exclusivos de Casa si el sitio y la preview están apagados. Archivos intactos |

`reservationMailRecover` es solo Restaurant (`reservationMail` de la raíz). No se toca.

Los cron HTTP `casa-reservation-mail` y `casa-reservation-reminders` deben permanecer **pausados**. Aunque alguien los dispare, las rutas no leen ni escriben Casa mientras las banderas estén apagadas.

## Independencia de App Hosting y Cloud Functions

App Hosting (`apphosting.yaml`) y Cloud Functions (`functions/src/index.ts`) **no comparten variables**.

- Apagar Casa en App Hosting no apaga por sí solo el respaldo de Casa.
- `reservationBackup` lee `PIU_CASA_PRODUCTION` de la función (`defineString`, default `off`).
- El respaldo operativo e histórico del Restaurant (`PIU_Respaldo_Reservas.xlsx` e `Historico_Restaurant_PIU.xlsx`) no usa esa bandera.

Tras un deploy autorizado de funciones, confirmar en la consola que `reservationBackup` tiene `PIU_CASA_PRODUCTION=off` (o sin valor) y que `reservationMailRecover` sigue con la config de Restaurant.

## Qué no se borra

- Código de Casa en `src/app/casa`, `src/app/casa-admin`, `src/lib/casa`, `src/server/casa`
- Documentos bajo `branches/casa-piu/`
- Fotos en Storage `casa-products/` y PNG en `public/`
- Cuentas de Auth y membresías de personal Casa
- Secretos `PIU_CASA_RESERVATION_MAIL_SECRET`, `PIU_CASA_NOTICES_CRON_SECRET` y `RESEND_API_KEY`
- Excel ya publicados en la carpeta Drive `1J-dpcUZXvxnNmYtmc5C76e-9nxrhBEMc`

No deshabilitar usuarios de Auth solo porque tengan membresía Casa: la misma cuenta puede operar el Restaurant.

## Reactivar Casa (solo con autorización)

Hacerlo en este orden. Cada paso de producción requiere aprobación explícita. No mezclar con cambios del Restaurant.

1. **Respaldo.** Ejecutar el procedimiento de respaldo final de más abajo, o un respaldo equivalente, y guardar las copias fuera de la rama de cierre.
2. **Reglas de Storage.** En `storage.rules`, volver `casa-products/{productId}/{file}` a `allow read: if true`. Publicar solo con `firebase deploy --only storage` autorizado. Restaurant (`products/`) no se modifica.
3. **Fotos públicas.** El middleware deja de devolver 404 cuando `PIU_CASA_PUBLIC` y `PIU_CASA_PRODUCTION` están en `on` en producción, o cuando `PIU_CASA_PREVIEW=on` en desarrollo.
4. **App Hosting** (`apphosting.yaml`), con redeploy autorizado:
   - `PIU_CASA_PRODUCTION=on`
   - `PIU_CASA_PUBLIC=on` solo si el sitio público debe abrir
   - `PIU_CASA_RESERVATIONS_WRITES=on` para altas y panel de reservas
   - `PIU_CASA_RESERVATION_STATUS=on` para seguimiento y cancelación del cliente
   - `PIU_CASA_RESERVATION_EMAILS=on` solo cuando se autorice el envío real
   - Definir `PIU_CASA_RESERVATION_EMAILS_SINCE` con un instante ISO **posterior** al momento de reactivar, para no drenar la cola vieja
5. **Rutas.** Con esas banderas vuelven `/casa`, `/casa/carta`, `/casa/reservas`, `/casa/reservas/estado`, `/casa-admin` y las APIs `/api/casa/*` y `/admin/casa/*`. El login del Restaurant **no** recrea `piu_casa_session` hasta que se restaure ese enlace a propósito.
6. **Permisos.** El panel Casa sigue usando membresías en `branches/casa-piu` y `requireCasaPermission`. Un rol de Restaurant no abre Casa. Revisar personal en `/casa-admin/personal` después de abrir el panel.
7. **Procesos.** Reanudar, si corresponde, los cron `casa-reservation-mail` (5 min) y `casa-reservation-reminders` (10 min) en `us-central1`, con Bearer de cada secreto. No dispararlos contra clientes reales sin una reserva de prueba.
8. **Respaldo periódico Casa.** Desplegar `reservationBackup` solo con autorización y definir **en la función** `PIU_CASA_PRODUCTION=on`. Verificar después que `PIU_Respaldo_Reservas.xlsx` e `Historico_Restaurant_PIU.xlsx` se siguen actualizando.
9. **Pruebas.** Emulador local primero (`demo-piu-pizza`). Luego una reserva de prueba del propietario. Restaurant se prueba en paralelo: carta, reservas, panel y respaldo horario.

Para un ensayo local sin producción: emulador `demo-piu-pizza`, `PIU_CASA_PREVIEW=on` y, si hace falta el panel, `PIU_CASA_PRODUCTION=on`. El emulador nunca envía Resend.

## Respaldo final de Casa PIÙ (no ejecutar sin autorización)

Objetivo: copia completa **antes** de un cierre definitivo. No borra nada. No escribe en Restaurant. No se corre contra producción hasta que el dueño lo autorice por escrito.

### Alcance

| Origen | Qué copiar |
|---|---|
| Firestore | Todo `branches/casa-piu/` (reservas, correo, avisos, carta, mesas, settings, métricas, membresías, auditoría) |
| Storage | Prefijo `casa-products/` |
| `public/` | `exterior_casapiu.png`, `exterior_casapiu.mobile.png`, `roll_casapiu_desktop.png`, `roll_casapiu_mobile.png`, `terraza_casapiu.png`, `terraza_casapiu2.png`, `not_image_casa_piu.png` |
| Drive | Carpeta Casa `1J-dpcUZXvxnNmYtmc5C76e-9nxrhBEMc` (`Reservas_Casa_PIU.xlsx`, `Historico_Casa_PIU.xlsx`) |
| Auth | Listado de UID con membresía Casa (exportar metadatos; no hace falta duplicar hashes de contraseña si ya hay export de Auth del proyecto) |
| Código | Tag o rama de solo lectura del commit que se va a cerrar |

Queda **fuera**: colecciones raíz del Restaurant (`reservations`, `products`, `reservationMail`, `staff`, `tables`, etc.).

### Procedimiento (cuando esté autorizado)

1. Avisar ventana. Restaurant sigue operando; este respaldo solo lee Casa.
2. Pausar, si estuvieran activos, los cron de correo y recordatorios Casa. No pausar `reservationBackup` ni `reservationMailRecover`.
3. Exportar Firestore **solo** del árbol Casa. Con Firebase CLI no hay export por subcolección: usar export administrado del proyecto **o** un script de lectura paginada (`limit(200)`, cursor, sin `offset`) que escriba JSONL fuera del repo. El script no debe listar colecciones raíz del Restaurant.
4. Copiar Storage `casa-products/` a un bucket o carpeta de resguardo. No borrar el origen.
5. Copiar los PNG de `public/` y los Excel de Drive Casa. No mover ni renombrar los archivos en producción.
6. Anotar recuentos: documentos por subcolección, archivos Storage, tamaño total, fecha/hora `America/Santiago`.
7. Verificar la copia: recontar, abrir 3 reservas al azar y 3 fotos. Guardar el acta junto al respaldo.
8. Recién entonces decidir si el cierre definitivo incluye reglas, hosting o functions. Cualquier `firebase deploy` sigue necesitando aprobación.

### Ensayo local del procedimiento

En el emulador `demo-piu-pizza` se puede ensayar la lectura paginada de `branches/casa-piu/` y comprobar que `reservations` de Restaurant no entra en el export. No usar el proyecto `piu-pizza-cl` para el ensayo.

### Criterio de listo

- Copia verificada y fuera del hosting.
- Restaurant intacto (conteos de `reservations` y `products` iguales antes y después).
- Casa sigue apagada en banderas, rutas y procesos.
- Nadie borró documentos, fotos ni cuentas.
