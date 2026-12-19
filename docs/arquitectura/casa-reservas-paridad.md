# Casa PIÙ — paridad de reservas con Restaurant

Motor alineado al de Restaurant (`capacity`, `day-policy`, `validation`, `transitions`) escribiendo solo en `branches/casa-piu/`.

## Diferencia operativa

- No hay salón ni terraza en la UI: cupo web único (`sectors.salon.web`; `terrace.web` siempre 0).
- Internamente se usa la zona `salon` del esquema compartido para holds (`reservationHolds/{fecha}_salon`).

## Interruptores

- `PIU_CASA_RESERVATIONS_WRITES=on` — altas públicas y staff (emulador o `PIU_FIREBASE_DATA=on`).
- `PIU_CASA_RESERVATION_STATUS=on` — seguimiento público Casa.

## Archivos principales

- `src/server/casa/reservations/parity-service.ts` — flujo Restaurant (pendiente sin cupo, confirmación con personas).
- `src/server/casa/operations/restaurant-rules.ts` — configuración de horarios y cupo web.
- `POST /api/casa/reservations` — misma forma que Restaurant; fija `preferredZone: salon`.
- `POST /api/casa/reservations/cancel` — el cliente cancela con el enlace o el código `CASA-`; el panel puede revertir con `restore`.
- `tests/casa-reservations-parity.emulator.test.mjs` — cupo, sobrecupo y config sin tocar raíz.

## UI y desk

- Formulario `/casa/reservas` (propietario / `PIU_CASA_RESERVATIONS_WRITES=on`) sin paso de zona.
- Desk `/admin/casa/desk` enruta a `parity-desk` cuando el interruptor está activo; el motor legacy (`staffCasaReservation`) responde `conflict` si ambos estuvieran encendidos.
- Configuración y disponibilidad usan `RestaurantSettings` / `webQuotaRows` con `singleSector` y `QuotaGridGeneral`.

## Panel

- Reservas y el inicio usan `listReservationsForStaff` y `reservationSummary` (hoy, futuras, pasadas, pendientes, filtros, cursor y conteos globales).
- Atención usa `listCasaServiceBoard`: reservas del día, ordenadas por hora, sin depender de la fecha de alta.
- La ficha de Casa replica correo, historial del correo, promociones, seguimiento, revocación y excepción de cupo. No muestra zona ni asignación de mesas.
- Apagar `PIU_CASA_RESERVATIONS_WRITES` bloquea escrituras. El motor de mesas no vuelve a escribir. La lectura de documentos anteriores se mantiene.

## Métricas

- La ocupación usa `sectors.salon.web`. No hay rotación de mesas.
- `/casa/reservas` mide la visita en `branches/casa-piu/metricsDays` (incluye llegada a datos y envío).