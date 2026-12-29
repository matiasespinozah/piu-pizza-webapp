# Checklist de despliegue — cierre de Casa PIÙ

Este documento es la lista operativa para publicar el cierre. **No autoriza por sí solo** un merge, un deploy ni un cambio en Firebase de producción. Cada paso de producción requiere aprobación explícita del dueño.

Guía hermana: [`casa-piu-reactivacion.md`](./casa-piu-reactivacion.md) (cómo volver a encender Casa y cómo hacer el respaldo final).

Rama de trabajo: `feature/cierre-casa-piu`. Producción (`piu-pizza-cl`, https://piupizzas.cl) no cambia hasta mergear `develop` → `main` y, aparte, publicar reglas o funciones.

La prioridad es que el Restaurant siga operando: carta, reservas, panel, mantenimiento y respaldos.

Un Pull Request en borrador hacia `develop` solo dispara CI (lint, tipos, changelog y build). **No despliega** App Hosting. Producción solo cambia al mergear `develop` → `main`, y Functions/Storage solo con `firebase deploy` autorizado.

## Lectura de variables de producción (solo lectura)

No modificar valores. Hace falta una sesión de Firebase CLI o de la consola:

```bash
firebase login
firebase login:list
firebase apphosting:backends:list --project piu-pizza-cl
firebase apphosting:backends:get piu-pizza-webapp --project piu-pizza-cl
```

Anotar, sin cambiarlos:

| Variable | Dónde vive | Qué debe seguir igual al cerrar Casa |
|---|---|---|
| `PIU_RESERVATIONS_WRITES` | Consola App Hosting (no está en `apphosting.yaml`) | El valor que tenga hoy el Restaurant |
| `PIU_RESERVATION_STATUS` | Consola App Hosting (no está en `apphosting.yaml`) | El valor que tenga hoy el Restaurant |
| `PIU_RESERVATION_EMAILS` | `apphosting.yaml` (sin definir) | Sigue sin definir, salvo autorización |
| `PIU_FIREBASE_DATA` | Consola / runtime | El valor que tenga hoy |
| `PIU_CASA_*` | `apphosting.yaml` | Pasan a `off` solo después del rollout autorizado |
| `minInstances` | `apphosting.yaml` | `0` |

Si la CLI no tiene sesión, no se pueden leer los valores efectivos de la consola. El YAML versionado del Restaurant no cambia en esta rama.

## 0. Antes de tocar producción

- [ ] CI en verde en la rama y en el PR hacia `develop` (lint, tipos, changelog/versiones, build).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build` locales sin errores.
- [ ] Confirmar en el diff contra `develop` que el motor de reservas, carta y personal del Restaurant no cambió, salvo el recorte de Casa (login, mantenimiento, respaldo horario).
- [ ] Emulador `demo-piu-pizza`: Restaurant (inicio, carta, reservas, seguimiento, mesas, cierre de día, panel, roles) y Casa cerrada (`/casa` → `/`, APIs 503, PNG 404).
- [ ] No commitear `.env*`. No usar `gcloud`. Solo Firebase CLI y la consola, cuando esté autorizado.
- [ ] Avisar ventana. El Restaurant puede seguir abierto; el modo mantenimiento es opcional y lo decide el dueño.

## 1. Respaldo final de Casa PIÙ (antes del cierre en producción)

No borra nada. No escribe en Restaurant. No se ejecuta contra `piu-pizza-cl` sin autorización escrita.

Seguir el procedimiento de [`casa-piu-reactivacion.md`](./casa-piu-reactivacion.md#respaldo-final-de-casa-più-no-ejecutar-sin-autorización):

- [ ] Pausar, si estuvieran activos, los cron `casa-reservation-mail` y `casa-reservation-reminders`. No pausar `reservationBackup` ni `reservationMailRecover`.
- [ ] Copiar Firestore solo de `branches/casa-piu/` (lectura paginada, `limit(200)`, cursor, sin `offset`). No listar colecciones raíz del Restaurant.
- [ ] Copiar Storage `casa-products/` a una carpeta de resguardo. No borrar el origen.
- [ ] Copiar los PNG de Casa en `public/` y los Excel de Drive Casa (`1J-dpcUZXvxnNmYtmc5C76e-9nxrhBEMc`).
- [ ] Anotar recuentos, fecha/hora `America/Santiago`, y verificar 3 reservas y 3 fotos al azar.
- [ ] Confirmar que los conteos de `reservations` y `products` del Restaurant no cambiaron.

Hasta que ese respaldo esté verificado, no publicar reglas de Storage ni apagar procesos en producción.

## 2. App Hosting

El merge a `main` dispara el backend `piu-pizza-webapp` (`us-central1`). `minInstances` sigue en `0`.

`apphosting.yaml` de esta rama deja Casa apagada:

| Variable | Valor de cierre |
|---|---|
| `PIU_CASA_PRODUCTION` | `off` |
| `PIU_CASA_PUBLIC` | `off` |
| `PIU_CASA_RESERVATIONS_WRITES` | `off` |
| `PIU_CASA_RESERVATION_STATUS` | `off` |
| `PIU_CASA_RESERVATION_EMAILS` | `off` |

No definir `PIU_CASA_PREVIEW`, `PIU_CASA_CATALOG_FIXTURE` ni `PIU_CASA_SIMULATED_IDENTITY`.

Las banderas de Casa se leen en **build y runtime**. Un cambio de bandera sin nuevo rollout puede dejar `/casa`, `robots.txt` y `sitemap.xml` con el HTML prerenderizado anterior. Cualquier reactivación pública exige rebuild + redeploy con `PIU_CASA_PUBLIC=on` y `PIU_CASA_PRODUCTION=on`.

Después del rollout:

- [ ] En la consola de App Hosting, confirmar las cinco banderas Casa en `off`.
- [ ] https://piupizzas.cl `/`, `/carta`, `/reservas`, `/reservas/estado`, `/nosotros` responden y no muestran Casa.
- [ ] `/experiencias` y `/restaurante` redirigen a `/`.
- [ ] `/casa`, `/casa/carta`, `/casa/reservas`, `/casa/reservas/estado` redirigen a `/`.
- [ ] `/casa-admin` y `/admin/casa/*` no abren el panel Casa.
- [ ] `POST /api/casa/reservations` y seguimiento/cancelación Casa responden 503.
- [ ] `/robots.txt` incluye `Disallow: /casa`. `/sitemap.xml` no lista Casa.
- [ ] PNG exclusivos de Casa (`/exterior_casapiu.png` y el resto de la lista del middleware) responden 404.
- [ ] Login propietario → `/admin`. Admin y mesero entran a su panel. El mesero no abre `/admin/reservas`.
- [ ] Crear, confirmar, reagendar y cancelar una reserva de prueba del Restaurant. Cerrar un día y comprobar el mensaje público.
- [ ] Carta admin y personal del Restaurant cargan.
- [ ] Mantenimiento: el propietario puede leer el interruptor. No activarlo en producción salvo decisión del dueño.
- [ ] `PIU_RESERVATION_EMAILS` del Restaurant sigue como esté hoy (apagado salvo autorización).

## 3. Cloud Functions

App Hosting y Cloud Functions **no comparten variables**. Publicar el sitio no apaga el respaldo de Casa.

Funciones relevantes:

| Función | Qué debe quedar |
|---|---|
| `reservationBackup` | Sigue generando `PIU_Respaldo_Reservas.xlsx` e `Historico_Restaurant_PIU.xlsx`. Omite Casa si `PIU_CASA_PRODUCTION` de **la función** no es `on` (default `off`). |
| `reservationMailRecover` | Solo Restaurant. No se toca su lógica. |

Cuando el deploy de funciones esté autorizado:

```bash
firebase deploy --only functions --project piu-pizza-cl
```

- [ ] En la consola, `reservationBackup` tiene `PIU_CASA_PRODUCTION=off` (o sin valor).
- [ ] Forzar una corrida de `reservationBackup` y comprobar que los Excel del Restaurant se actualizan.
- [ ] Confirmar que `Reservas_Casa_PIU.xlsx` e `Historico_Casa_PIU.xlsx` **no** se reescriben mientras Casa esté cerrada.
- [ ] Cron Casa siguen **pausados**.
- [ ] `reservationMailRecover` sigue en la misma configuración de Restaurant.

Si solo se publica App Hosting y no las funciones, el sitio Casa queda cerrado y el respaldo horario de Casa puede seguir hasta el deploy de `reservationBackup`.

## 4. Storage

Las reglas del repo cierran la lectura pública de `casa-products/`. Restaurant (`products/`) sigue en lectura pública. El navegador no escribe.

Publicar solo con autorización:

```bash
firebase deploy --only storage --project piu-pizza-cl
```

- [ ] Una URL antigua de `casa-products/` deja de ser legible sin credencial.
- [ ] Una foto de `products/` del Restaurant sigue cargando en `/carta`.
- [ ] Los archivos de Casa **no** se borran.

App Hosting no publica `storage.rules`. Hasta este deploy, las fotos de Casa en Storage pueden seguir públicas aunque el sitio ya no las enlace.

Firestore rules no cambian en este cierre. No hace falta `firebase deploy --only firestore` salvo otro cambio autorizado.

## 5. Correos y procesos Casa

- [ ] `PIU_CASA_RESERVATION_EMAILS=off`. No drenar la cola vieja.
- [ ] Conservar secretos `PIU_CASA_RESERVATION_MAIL_SECRET`, `PIU_CASA_NOTICES_CRON_SECRET` y `RESEND_API_KEY`.
- [ ] `POST /admin/casa/reservations/mail` y `/api/casa/reminders` responden cierre / 404.
- [ ] No deshabilitar cuentas de Auth solo por membresía Casa: la misma cuenta puede operar el Restaurant.

## 6. Rollback

Orden inverso, siempre con autorización. El rollback **no** borra datos de Casa ni del Restaurant.

1. **App Hosting.** Revertir `main` al commit anterior al cierre (PR / revert autorizado) **o** volver a desplegar el rollout previo en la consola. Comprobar `/`, `/carta` y `/reservas` del Restaurant.
2. **Banderas.** Si hay que reabrir Casa: rebuild con `PIU_CASA_PRODUCTION=on` y, si corresponde, `PIU_CASA_PUBLIC=on`. Seguir [`casa-piu-reactivacion.md`](./casa-piu-reactivacion.md). Un cambio de bandera sin rebuild puede no abrir las páginas prerenderizadas.
3. **Storage.** Si el rollback incluye fotos públicas de Casa: en `storage.rules`, `casa-products/{productId}/{file}` vuelve a `allow read: if true`, luego `firebase deploy --only storage`. Restaurant no se modifica.
4. **Functions.** Si el rollback incluye respaldo Casa: desplegar `reservationBackup` y definir en **la función** `PIU_CASA_PRODUCTION=on`. Verificar después los Excel del Restaurant.
5. **Cron Casa.** Reanudar solo si Casa vuelve a operar y hay una reserva de prueba.
6. **Mantenimiento.** Si se usó durante la ventana, el propietario lo apaga desde Configuración.

No usar el borrado de `branches/casa-piu/`, de `casa-products/` ni de cuentas Auth como rollback.

## 7. Criterio de listo

- Restaurant público y panel operativos en producción.
- Casa sin acceso público, sin panel y sin procesos activos.
- Respaldo final de Casa verificado y guardado fuera del hosting.
- Storage y Functions alineados con el cierre, o riesgo aceptado por escrito si se publican después.
- Acta: hora, commit desplegado, recuentos del respaldo, resultado de las pruebas del Restaurant.

## 8. Orden del miércoles 30 de diciembre (solo con autorización)

Nada de esta lista se ejecuta el 29. El 30, después de la autorización escrita:

1. Iniciar sesión en Firebase CLI (`firebase login`) y **leer** las variables de App Hosting. No cambiarlas todavía.
2. Ejecutar el respaldo final de Casa ([sección 1](#1-respaldo-final-de-casa-più-antes-del-cierre-en-producción)). Verificar recuentos. Restaurant intacto.
3. Merge autorizado `feature/cierre-casa-piu` → `develop` (CI en verde). Todavía no hay deploy.
4. Merge autorizado `develop` → `main`. Eso dispara App Hosting. Esperar el rollout.
5. Verificar Restaurant en https://piupizzas.cl (carta, reservas, panel, mesero, mantenimiento del propietario).
6. Publicar Functions: `firebase deploy --only functions --project piu-pizza-cl`. Confirmar Excel del Restaurant y que Casa ya no se respalda.
7. Publicar Storage: `firebase deploy --only storage --project piu-pizza-cl`. Fotos del Restaurant siguen públicas; `casa-products/` deja de serlo. No borrar archivos.
8. Completar las verificaciones posteriores ([sección 2](#2-app-hosting) a [sección 5](#5-correos-y-procesos-casa)).
9. Recién entonces abrir la fase 2 en una rama nueva desde `develop`.

Si el Restaurant falla en el paso 5, detener Functions y Storage y aplicar el [rollback](#6-rollback).
