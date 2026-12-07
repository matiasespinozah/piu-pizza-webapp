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

## Pendiente de cerrar en UI

- Formulario público Casa reutilizando pasos de Restaurant sin selector de zona (hoy demo legacy en emulador).
- Panel `/casa-admin/reservas` con listas SSR y grilla `webQuotaRows` solo columna general.
- Retirar motor legacy de zonas/mesas (`lib/casa/reservations.ts`) cuando el desk use solo paridad.