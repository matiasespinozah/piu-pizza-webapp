# Hito 12D — Activación operativa Casa PIÙ (producción)

Guía para dejar Casa PIÙ funcional en `piu-pizza-cl` **sin tocar Restaurant**. El código ya está en `main`; lo que falta es **carga de datos**, **variables de entorno** y **cron/secretos**.

Con `PIU_CASA_PUBLIC=on` en App Hosting (tras redeploy autorizado), `/casa` y la carta son públicas. Sin esa variable, solo el propietario ve `/casa`, `/casa-admin` y las APIs con sesión.

## Estado por área

| Área | En código (main) | En Firebase / hosting hoy | Para pruebas privadas del propietario |
|------|------------------|---------------------------|----------------------------------------|
| Carta pública y admin | Operativa | **Pendiente de datos** | Importar JSON → `branches/casa-piu/` |
| Reservas (formulario, admin, atención, historial, disponibilidad) | Operativa | **Pendiente de configuración** | `PIU_CASA_RESERVATIONS_WRITES=on` en App Hosting + redeploy **autorizado** |
| Seguimiento `/casa/reservas/estado` | Operativa | **Pendiente de configuración** | `PIU_CASA_RESERVATION_STATUS=on` en App Hosting + redeploy **autorizado** |
| Configuración (cupos, horarios, recepción) | Operativa | **Pendiente de configuración** | Mismas escrituras + el propietario carga datos en `/casa-admin/configuracion` |
| Métricas Casa | Operativa | Operativa (lectura con `PIU_CASA_PRODUCTION=on`) | — |
| Personal / invitaciones Casa | Operativa | **Pendiente de uso** | Invitar desde `/casa-admin/personal` |
| Campana (staffNotifications) | Operativa | Operativa cuando hay eventos | Sin correo real hasta activar Resend |
| Correos Resend Casa | Operativa | **Pendiente de credenciales** | Ver [correos-casa.md](../arquitectura/correos-casa.md) — **no activar envíos sin fecha `SINCE`** |
| Respaldos Excel (4 archivos) | Operativa en función | **Pendiente de configuración** | Carpetas Drive + `PIU_BACKUP_*` en Cloud Functions |
| Restaurant (carta, reservas, correos, Excel operativo) | Sin cambios requeridos | Operativo en vivo | **No modificar** |

## 1. Carta (9 categorías, 73 productos)

**Estado (dic 2026):** importación aplicada en `piu-pizza-cl` — 9 categorías, 73 productos en `branches/casa-piu/`, `catalog/public` publicado, sin fotos. Restaurant `catalog/public` sin cambios (14 categorías). Verificación Firestore: productos almacenados `active`, `isVisible`, `availability: available`, `imageUrl: null`.

Fuente: `data/catalog/carta_casa_piu.json`. Destino único: `branches/casa-piu/{categories,products,catalog/public}`.

### 1.1 Validar (sin Firebase)

```bash
node --import ./tests/register-alias.mjs scripts/import-casa-catalog-run.mjs --solo-validar
```

Debe reportar 9 categorías y 73 productos publicables.

### 1.2 Vista previa productiva (solo lectura)

Requisitos: credenciales ADC (`gcloud auth application-default login` con cuenta que lea Firestore en `piu-pizza-cl`).

```bash
export PIU_CASA_CATALOG_PREVIEW_PRODUCTION=on
export PIU_FIREBASE_DATA=on
node scripts/import-casa-catalog.mjs --produccion --vista-previa
```

Revisar crear / actualizar / desactivar. Si ya había productos editados en `/casa-admin/carta`, la reimportación **conserva** precio, foto, visibilidad, disponibilidad y destacado (`catalog-import-merge`).

### 1.3 Importar en producción

Solo tras aprobar la vista previa:

```bash
export PIU_CASA_CATALOG_IMPORT_PRODUCTION=on
export PIU_FIREBASE_DATA=on
node scripts/import-casa-catalog.mjs --produccion
```

- Alta inicial: productos **activos, visibles y disponibles**, sin fotos (`imageUrl: null`).
- Publica `branches/casa-piu/catalog/public` en una transacción.
- **No** toca `categories/`, `products/` ni `catalog/public` de Restaurant.

### 1.4 Verificar (propietario)

1. `/casa/carta` — categorías y productos (sesión propietario).
2. `/casa-admin/carta` — misma carta editable.
3. Restaurant `/carta` — sin cambios.

Detalle: [casa-catalogo-importacion.md](../arquitectura/casa-catalogo-importacion.md).

## 2. Reservas y configuración

Motor único: `parity-service` (capacidad general por personas, zona interna `salon`). El motor de mesas legacy **no escribe** (`legacy-disabled`).

### 2.1 Variables App Hosting (requiere redeploy — solo con tu autorización)

`PIU_CASA_RESERVATIONS_WRITES` y `PIU_CASA_RESERVATION_STATUS` están en `apphosting.yaml` en la rama `develop` (pruebas privadas). **Producción** las aplica al mergear a `main` y redeployar App Hosting.

En consola Firebase → App Hosting → Variables, **sin** tocar Restaurant:

| Variable | Valor sugerido para pruebas privadas | Efecto |
|----------|--------------------------------------|--------|
| `PIU_CASA_PRODUCTION` | `on` (ya está) | Datos reales Casa |
| `PIU_CASA_RESERVATIONS_WRITES` | `on` | Formulario, desk, cupos, confirmaciones |
| `PIU_CASA_RESERVATION_STATUS` | `on` | Seguimiento en `/casa/reservas/estado` |
| `PIU_CASA_PUBLIC` | `on` | Sitio `/casa` abierto al público |

**No** definir `PIU_CASA_PREVIEW`, `PIU_CASA_CATALOG_FIXTURE` ni `PIU_CASA_SIMULATED_IDENTITY` en producción.

Tras el redeploy, el propietario puede usar reservas, atención, historial y disponibilidad en `/casa-admin`. Sin cupos y horarios cargados, el motor responde **no configurado** (`admitStored` / `capacity_unconfigured`) — es lo esperado hasta que completes la configuración.

### 2.2 Configuración real (propietario)

En `/casa-admin/configuracion` (con escrituras activas):

- Capacidad general (`sectors.salon.web`), máximo por reserva, duración del servicio.
- Horario semanal y mensajes.
- Pausa de recepción y días completos en **Reservas** (misma UX que Restaurant).

No inventar valores en documentación ni scripts: tú defines los números reales.

## 3. Correos y campana

Cola: `branches/casa-piu/reservationMail`. Avisos staff: `branches/casa-piu/staffNotifications` (campana del admin Casa).

### 3.1 Antes de cualquier envío real

1. `RESEND_API_KEY` en Secret Manager (compartida con Restaurant; Casa solo la **lee**).
2. `PIU_CASA_RESERVATION_EMAILS=on` en App Hosting.
3. **`PIU_CASA_RESERVATION_EMAILS_SINCE`** — instante ISO **posterior** a hoy; todo lo anterior queda `skipped` (`before_activation`).
4. `PIU_CASA_RESERVATION_EMAIL_FROM` (ej. `Casa Più <reservas@piupizzas.cl>`).
5. `PIU_CASA_RESERVATION_MAIL_SECRET` (Bearer ≥ 16 caracteres) → cron `POST /admin/casa/reservations/mail`.
6. `PIU_CASA_NOTICES_CRON_SECRET` → cron `POST /api/casa/reminders` (solo **encola** recordatorios).

Hacen falta **dos** cron programados (envío y recordatorios). Idempotencia: `{reservationId}_{kind}_r{revision}`.

En emulador los correos **nunca** salen aunque el interruptor esté `on`.

Checklist completo: [correos-casa.md](../arquitectura/correos-casa.md).

## 4. Respaldos Excel (cuatro archivos)

| Archivo | Venue | Carpeta hoy |
|---------|--------|-------------|
| `PIU_Respaldo_Reservas.xlsx` | Restaurant | `0AOGhjSyhqHexUk9PVA` (operativo, **no cambiar**) |
| `Historico_Restaurant_PIU.xlsx` | Restaurant | `PIU_BACKUP_RESTAURANT_HISTORICAL_FOLDER_ID` (vacío = no genera) |
| `Reservas_Casa_PIU.xlsx` | Casa | `PIU_BACKUP_CASA_FOLDER_ID` |
| `Historico_Casa_PIU.xlsx` | Casa | misma carpeta parent que operativo Casa |

Cuenta de servicio: `piu-respaldo-reservas@piu-pizza-cl.iam.gserviceaccount.com`.  
Función: `reservationBackup` (horaria, `America/Santiago`). Si la carpeta Casa está vacía, el barrido Casa reporta `casa_closed` y **no afecta** el Excel operativo de Restaurant.

Variables en la función (Firebase / `firebase.json` params), no en App Hosting: ver [respaldo-multisucursal.md](../arquitectura/respaldo-multisucursal.md).

## 5. Orden recomendado (pruebas privadas)

1. Validar JSON localmente.
2. Vista previa productiva de carta → importar carta.
3. Verificar `/casa/carta` y `/casa-admin/carta`.
4. Activar `PIU_CASA_RESERVATIONS_WRITES` y `PIU_CASA_RESERVATION_STATUS` en App Hosting (**solo con redeploy autorizado**).
5. Cargar configuración de capacidad y horarios en el admin.
6. Probar ciclo: solicitud → confirmación → atención → seguimiento → reagendar / excepción de cupo.
7. Revisar campana de notificaciones en el panel Casa.
8. Cuando quieras correos reales: secretos + `EMAILS_SINCE` + crons (paso 3).
9. Cuando quieras Excel Casa: carpetas Drive + variables de función (paso 4).
10. **Último paso futuro:** `PIU_CASA_PUBLIC=on` — apertura al público (fuera de este hito).

## 6. Lo que no se hace en esta activación

- Modificar código, datos, reglas o variables de **Restaurant**.
- Encender `PIU_CASA_PUBLIC`.
- Activar mantenimiento global (`PIU_MAINTENANCE_MODE` sigue como en producción; no forzar candado global).
- Fusionar a `main` ni redeploy sin autorización explícita del propietario.

## Referencias

- Reservas parity: [casa-reservas-paridad.md](../arquitectura/casa-reservas-paridad.md)
- Despliegue nocturno (carta): [hito-12-despliegue-nocturno.md](./hito-12-despliegue-nocturno.md)