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
- `tests/casa-reservations-parity.emulator.test.mjs` — cupo, sobrecupo y config sin tocar raíz.

## UI y desk

- Formulario `/casa/reservas` (propietario / `PIU_CASA_RESERVATIONS_WRITES=on`) sin paso de zona.
- Desk `/admin/casa/desk` enruta a `parity-desk` cuando el interruptor está activo; el motor legacy (`staffCasaReservation`) responde `conflict` si ambos estuvieran encendidos.
- Configuración y disponibilidad usan `RestaurantSettings` / `webQuotaRows` con `singleSector` y `QuotaGridGeneral`.

## Pendiente / diferencias

- Recepción del día en reservas Casa (`ReservationReception`) aún no cableada al parity; usar configuración + `save-day` vía API de mesas Casa.
- Rutas `/casa-admin/mesas` y componentes legacy de zonas/mesas siguen en el repo para entornos sin `PIU_CASA_RESERVATIONS_WRITES` (solo emulador sin interruptor).