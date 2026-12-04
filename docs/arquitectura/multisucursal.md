# Arquitectura multisucursal

Restaurant PIÙ sigue operando con el código que ya está en producción. Casa PIÙ tiene identidad en `src/lib/branches/` y, desde el Hito 2, un árbol de datos propio. Ese árbol no está conectado a reservas, carta, admin ni páginas públicas.

## Arquitectura definitiva

Una sola aplicación Next.js, un solo Firebase y un solo dominio. La operación queda separada:

- Restaurant PIÙ conserva sus colecciones raíz y sus servicios. No se les agrega `branchId` y no se migran sus documentos.
- Casa PIÙ escribe y lee únicamente bajo `branches/casa-piu/`. La lista vive en `src/lib/casa/locations.ts`.
- Se reutilizan componentes y la lógica que no conoce Firestore. No se extrae el motor de reservas de Restaurant en este hito.
- El Admin SDK no obedece las reglas de Firestore. El aislamiento es la ruta fija `collection("branches").doc("casa-piu")` más identificadores validados. Un nombre de colección igual al de Restaurant no la abre: el primer segmento no es esa colección.
- Esta capa todavía no tiene endpoint. Además se niega a hablar con Firestore si el proceso no apunta al emulador en `127.0.0.1` o `localhost` y a un proyecto `demo-`. `PIU_FIREBASE_DATA=on` no la habilita.

```text
branches/casa-piu/
  reservations/{id}
  reservationDays/{fecha}
  reservationHolds/{fecha}_{zona}
  reservationAccess/{id}
  reservationRate/{id}
  reservationStatusRate/{id}
  tables/{id}
  zones/{id}
  categories/{id}
  products/{id}
  settings/operations
  catalog/public
  metricsDays/{fecha}
  metricsCarta/{id}
  reservationMail/{id}
  staffNotifications/{id}
  auditLogs/{id}
```

`reservationRate` y `reservationStatusRate` quedan reservados para el límite de intentos. `metricsCarta` evita que una métrica de la carta de Casa caiga en la colección raíz. El personal y las invitaciones no se copian aquí: la autorización es un hito posterior. Mientras no exista, no hay ruta que llame a `src/server/casa/`.

Los id los construye esta capa. Una barra, `..` o `%2F` se rechaza. `settings` solo acepta `operations` y `catalog` solo acepta `public`. Un hold tiene que ser `fecha_zona`, con la zona ya validada, no el id histórico `fecha_salon`.

## Qué queda decidido

- Un solo Next.js, un solo Firebase y las colecciones actuales de Restaurant, sin modificarlas.
- Identificador inmutable `branchId`. Los primeros valores son `restaurant` y `casa-piu`.
- Las URLs `/`, `/carta`, `/reservas` y `/nosotros` no se mueven. Casa usará después `/casa`, `/casa/carta` y `/casa/reservas`.
- `/nosotros` sigue siendo una sola página.
- El registro en código describe identidad, contacto ya publicado y si el local está apagado. No copia mesas, cupos ni horarios de reserva.
- La operación de Restaurant sigue en `restaurantSettings/operations` y `catalog/public`. Casa queda `unconfigured`: no se inventan zonas ni mesas.
- Casa está `disabled`. Ninguna capacidad (sitio, reservas, carta, admin, operación) está encendida. Nada del sitio lee esas banderas todavía, así que apagarlas aquí no cambia la página.
- Un id vacío o desconocido lanza `BranchIdError`. No se convierte en `restaurant`.
- La ruta histórica se elige solo con `branchForLegacyPublicRoutes()`, que exige exactamente un local marcado. No es un comodín ante errores.
- Si falta un dato de Casa, el valor es `null` y la operación se rechaza. No hay lectura de respaldo hacia Restaurant.

La pantalla de experiencias no entra en este trabajo. La home del dominio no cambia.

## Qué no es fuente de verdad

El registro no reemplaza Firestore. Restaurant se sigue leyendo de los documentos que ya existen. Los contratos de `src/lib/casa/contracts.ts` describen documentos de prueba (`fixture: true`, `purpose: "test"`). No son todavía el motor de reservas ni la carta pública. La configuración persistida solo es válida si dice `configured: false` y deja horarios, cupos, zonas y catálogo en `null`.

## Lógica que se puede reutilizar más adelante

Sin modificar, porque no abre Firebase ni trae zonas, cupos ni teléfonos de Restaurant:

- Estados de `src/lib/reservations/types.ts` (`ReservationStatus`). Casa los vuelve a declarar y el tipo tiene que coincidir.
- Transiciones, errores, tono de estado y la política de día en `src/lib/reservations/`.
- Cálculo de fechas de `src/lib/reservations/schedule.ts` (`todayIsoInSantiago`, `weekdayOf`). No usar `defaultWeek()`: ese horario es el de Restaurant.

Hace falta adaptación antes de importarlas, porque asumen salón, terraza, 19 y 15 mesas o el formulario público actual: `capacity.ts`, `validation.ts`, `operations.ts`, `configuration.ts`, `web-quota.ts`, `public-request.ts`, `service-tables.ts`, `backup-workbook.ts` y el correo en `mail/`.

Quedan exclusivas de Restaurant: `defaultWeek()`, los WhatsApp de `src/lib/site.ts`, el prefijo visible `PIU-` de `reference.ts` y `tracking-link.ts`, y todo `src/server/reservations/`. No se extrajo ese servicio.

## Rollback

Deshabilitar Casa no borra sus documentos. Cuando existan datos reales, apagar reservas o el sitio público tiene que conservar el historial y dejar una vía de administración para esas reservas. Volver a una versión anterior de Restaurant no exige tocar sus colecciones, porque Casa nunca escribió ahí. Borrar el árbol de Casa no es el procedimiento de rollback.

## Carta de Casa, Hito 4

`/casa/carta` compone el encabezado, las categorías y las fichas de la carta actual. No usa `CartaVisitMeter` ni `getPublicCatalog`. Si no hay catálogo, la página queda vacía. Un error de lectura no rellena productos de Restaurant.

La gestión está en `src/server/casa/catalog/service.ts`: crear y editar categorías y productos, y publicar `branches/casa-piu/catalog/public` en una transacción. Si la proyección falla, esa transacción no escribe. Todas las escrituras exigen el emulador `demo-` del Hito 2. No hay ruta de administración ni API. El futuro panel será `/admin/casa/carta` y tendrá que autorizar el establecimiento antes de llamar a estas funciones.

Los documentos de esta carta llevan `fixture: true` mientras no exista una carta real. La maqueta visual usa `PIU_CASA_CATALOG_FIXTURE=on` y nombres que empiezan por «Prueba». No copia la carta de Restaurant.

Las fotos de producto siguen en Storage bajo `products/{id}` con lectura pública. Esa regla no cubre un prefijo de Casa y no se amplió. Hasta el hito de imágenes, Casa guarda `imageUrl: null` y el sitio muestra la ilustración de «sin foto», no una foto de plato. La subida queda pendiente, sin API.

La caché pública de Restaurant usa el tag `catalog`. Casa no lo usa. Cuando la carta se publique de verdad, su tag tiene que ser propio.

El explorador de categorías y la ficha de producto todavía llaman al analytics compartido de Restaurant. En esta preview el proceso no es producción, así que no se envía nada. No hay medición propia de Casa y no se escribe `metricsDays`. Separar esas métricas es obligatorio antes de activar Casa en producción. Este hito no modifica Analytics.

## Vista previa del Hito 3

`/casa`, `/casa/carta` y `/casa/reservas` existen como páginas nuevas. No están en el sitemap. El layout llama a `notFound()` salvo que `PIU_CASA_PREVIEW` sea `on`, el proceso no sea `production` y `PIU_FIREBASE_DATA` no sea `on`. Un parámetro en la URL no la enciende. El registro de Casa sigue `disabled`.

La página usa la ficha ya publicada: Av. Santa Rosa 63, el horario de visita, el WhatsApp `56927214013` y el Instagram `casapiu.cl`. No hay fotografía de Casa en el repositorio; no se reutilizan las del restaurante. La carta de prueba está en el Hito 4. Las reservas en línea no están implementadas: `/casa/reservas` no abre el formulario de Restaurant.

`/nosotros` sigue siendo la página actual. Su encabezado vuelve al inicio del restaurante. Volver a Casa desde ahí queda para un hito en que se autorice tocar esa página.

## Operación de Casa, Hito 5

Las zonas, mesas, combinaciones, horarios, políticas, excepciones y bloqueos viven en `branches/casa-piu/`. Los contratos de operación están en `src/lib/casa/operations.ts` y las comprobaciones en `src/lib/casa/operations-rules.ts`. Las escrituras pasan por `src/server/casa/operations/service.ts`, solo en el emulador `demo-`. No hay ruta ni API.

Una zona tiene id estable y nombre editable. No está limitada a salón y terraza. Una mesa apunta solo a una zona de Casa y tiene mínimo y máximo de puestos, entre 1 y 30. Esos números son un techo técnico, no la capacidad del local. Desactivar o archivar una zona falla si todavía tiene una mesa activa, una combinación activa o una reserva de prueba con esa zona. No se borra el documento.

Una combinación activa reúne de 2 a 8 mesas de la misma zona, marcadas como combinables. Esas mesas dejan de sumar por separado. La capacidad física es la suma de los máximos, una sola vez. La capacidad operativa, la de reservas en línea y la reservada a quien llega sin reserva son tres cifras distintas. Si faltan, la configuración queda incompleta. Si se pasan de la capacidad física, es inválida.

El horario semanal no sale de `site.ts` ni de `defaultWeek()`. Cada día puede estar cerrado o tener hasta cuatro franjas. La franja de reservas tiene que caber dentro de la de atención. Un horario que cruza medianoche se rechaza. La zona horaria es `America/Santiago`, calculada con el calendario civil, sin un desfase UTC fijo. Una excepción de fecha reemplaza solo ese día y no guarda de nuevo la semana. Dos excepciones activas el mismo día son inválidas.

Un bloqueo (`blocks`) es una decisión del local, por mesa, zona o establecimiento, un día completo o un tramo. No usa `reservationHolds`. Esos holds quedan para el motor.

Los estados son: inexistente, incompleta, inválida, válida pero apagada (`availability: "off"`) y preparada (`availability: "ready"`). Preparada no cambia el registro: Casa sigue `disabled` y `onlineReservations` permanece en `false`. Los documentos llevan `fixture: true` y `purpose: "test"`. No hay una configuración comercial cargada.

El futuro panel puede llamar estas funciones desde `/admin/casa/mesas`, `/admin/casa/disponibilidad` y `/admin/casa/configuracion`, después de una autorización propia. Un rol de Restaurant no sirve para eso.

La prueba general `tests/public-surface.test.mjs` sigue prohibiendo que el sitio público importe el servidor. La única excepción nueva, del Hito 4, es la página `src/app/casa/carta/page.tsx`, igual que la carta de Restaurant. No se amplió en este hito.

## Motor de reservas, Hito 6

`src/lib/casa/reservations.ts` calcula horarios y mesas sin Firestore. `src/server/casa/reservations/service.ts` confirma la solicitud dentro de una transacción del emulador. El documento de control es `reservationDays/{fecha}`: guarda los códigos y las ocupaciones de ese día. Dos transacciones del mismo día compiten por ese documento y Firestore reintenta la que pierde. Una clave repetida con los mismos datos devuelve la misma solicitud; con datos distintos se rechaza.

Una combinación `temporary` no saca las mesas del conteo individual. Solo se usan juntas cuando el grupo no cabe en una sola. Si el campo no está, sigue el criterio del Hito 5: la combinación es permanente. Un intervalo ocupa `[inicio, fin)`: la reserva que termina a las 19:00 y la que empieza a las 19:00 no se pisan.

Los estados son los de Restaurant. Pendiente, confirmada, reagendada y llegada consumen cupo. Rechazada, cancelada y finalizada lo liberan. Repetir una cancelación no vuelve a liberar. El reagendamiento que no encuentra cupo no escribe. Un cambio de zona, mesa, bloqueo, cierre o cupo online se rechaza si ya hay una ocupación viva. No se cancelan reservas solas.

El código visible es `CASA-` y cuatro dígitos. No autoriza la consulta. El token aleatorio se guarda solo como hash en `reservationAccess`. La respuesta de seguimiento no lleva teléfono ni correo. Los límites por hora son 30 consultas de horario, 8 solicitudes y 20 seguimientos, en las colecciones de Casa. Esos números quedan para aprobación antes de producción.

`/casa/reservas` no llama al motor. Con la preview y `PIU_CASA_RESERVATIONS_FIXTURE=on` muestra un formulario de prueba y el código `CASA-DEMO`, sin guardar. En producción la preview sigue apagada. No hay correos ni WhatsApp. `assertCasaReadyForOperations()` sigue negando la operación.

## Consolidación, Hito 6.1

La estrategia de cupo es la A. No hay un servicio de holds. `holdMinutes` no forma parte del contrato. Una solicitud pendiente, al guardarse, escribe una ocupación `kind: "reservation"`. Un bloqueo administrativo sigue siendo un documento de `blocks`. Un hold viejo, si apareciera en el arreglo, deja de contar cuando `expiresAt` ya pasó y no se suma junto con la reserva. Nada de este motor lo crea.

Reservas y cambios de configuración leen y aumentan `coordination/operations` en la misma transacción. No basta con leer la colección: un documento nuevo también queda ordenado por esa revisión. Si la reserva entra primero, el cambio incompatible se rechaza. Si el cambio entra primero, la reserva incompatible se rechaza. Ninguna de las dos cancela ni mueve una reserva en silencio.

La idempotencia no usa la clave como id de la reserva. La reserva recibe un id aleatorio. El documento `reservationIdempotency/{sha256(credencial)}` guarda el hash del pedido y el token cifrado con AES-256-GCM; la clave sale de la credencial. Un reintento con la misma credencial y el mismo pedido devuelve el token. Otro pedido, una credencial distinta o el código `CASA-` no lo devuelve. La credencial tiene 64 caracteres hexadecimales y la genera el navegador; no es el código público.

El código `CASA-` y cuatro dígitos es diario en el arreglo del día y, además, único en `reservationCodes`. Al agotar los 10000, la transacción se revierte. El reagendamiento conserva el código. Sirve para decirlo, para un futuro Excel y para un aviso; no autoriza la consulta. Los códigos `PIU-` no se tocan.

El tope de 80 ocupaciones es técnico, por el tamaño del documento y la contención, no un cupo del local. La ocupación 81 rechaza con `conflict/day` antes de dejar una reserva sin ocupación. Cancelar saca la ocupación del arreglo, así que deja de contar. Un hold vencido que siguiera en el arreglo sí contaría; este motor no lo escribe.

La hora civil sale de `America/Santiago` con `Intl`, no de un desfase fijo. Una hora ambigua o inexistente no se acepta. Las utilidades de Restaurant no cambian.

Los límites de 30, 8 y 20 por hora siguen sin aprobación de producción. El contador se confirma en su propia transacción antes del trabajo, así que una solicitud inválida o rechazada igual consume. El reintento legítimo de la misma credencial no consume otro cupo de creación. La demostración no acepta la clave de tasa que mande el navegador: usa `casa-demo-loopback`.

La página conectada al emulador aparece solo con `PIU_CASA_PREVIEW=on`, `PIU_CASA_RESERVATIONS_EMULATOR=on`, proceso distinto de producción y sin `PIU_FIREBASE_DATA=on`. El proceso que escucha es `src/server/casa/reservations/demo-server.ts`, en `127.0.0.1:3099`. Cada solicitud vuelve a comprobar el emulador de loopback y el proyecto `demo-`. Si el emulador no está, la operación falla. No hay fallback al proyecto real. La vista con `PIU_CASA_RESERVATIONS_FIXTURE=on` sigue siendo el formulario que no guarda y muestra `CASA-DEMO`.

## Autorización de Casa, Hito 7A

La identidad sigue siendo Firebase Authentication, compartida. Los permisos de Casa no viven en el claim `role` ni en el directorio de personal de Restaurant.

Una membresía es el documento `branches/casa-piu/memberships/{uid}`. Guarda la plantilla, la lista explícita de permisos, el estado (`active`, `suspended` o `revoked`) y la revisión. Cambiar una plantilla más adelante no reescribe a quien ya la tiene: el documento es la fuente de verdad. Una membresía revocada queda sin permisos. Suspender Casa no suspende la cuenta ni toca el rol de Restaurant.

Las plantillas son `administrador`, `reservas`, `carta`, `mesero`, `lectura` y `personalizado`. Los permisos `staff.read`, `staff.invite`, `staff.permissions` y `staff.suspend` no caben en una membresía. Solo los tiene el propietario global, y solo si la identidad simulada trae `restaurantRole: superadmin`, la cuenta activa y la sesión válida. Un administrador de Casa no se convierte en propietario.

`requireCasaPermission` lee la membresía en cada llamada. No hay caché. `runCasaAuthorized` repite esa lectura dentro de la transacción de la operación. Si alguien revoca mientras tanto, la revisión no coincide o el estado ya no está activo y la operación se niega. Revocar el refresh token no reemplaza esa lectura.

Las pruebas del Hito 7A usan identidades simuladas. `sealSimulatedCasaIdentity` se niega en producción y también si el emulador de Auth está encendido, así que no puede sustituir una sesión real. `readStaffRole` sigue aceptando solo `superadmin`, `admin` y `mesero`.

La invitación de Casa empezó como contrato en `src/lib/casa/invitations.ts`. El Hito 7B la guarda en el emulador.

Casa sigue apagada. Los drills no se convirtieron en servicios de producción.

## Sesión de Casa, Hito 7B

La identidad verificada sale de Firebase Auth Emulator: `verifyIdToken` o `verifySessionCookie` con revocación, el proyecto `demo-` y `getUser`. El navegador no envía el uid, el rol ni la membresía. El propietario global solo se reconoce si el claim actual es `superadmin`, la cuenta no está deshabilitada y la ficha `staff`, si existe, está activa. Si no hay ficha, se conserva el caso del primer propietario. Esa lectura no escribe Restaurant.

La cookie es `piu_casa_session`, HttpOnly, SameSite Lax y ocho horas. En el emulador local no lleva Secure porque el sitio es HTTP. En producción las rutas responden 404 antes de crear una cookie. Cerrar sesión en Casa borra esa cookie y no toca `piu_session` ni revoca los refresh tokens, porque esa revocación también sacaría al trabajador de Restaurant. Una copia robada de la cookie sigue siendo válida hasta que expire, se deshabilite la cuenta o se revoque la membresía. El cierre global queda para más adelante.

`/admin` no tiene un layout raíz. El guard de Restaurant está en `src/app/admin/(panel)/layout.tsx`. Las rutas de prueba del Hito 7B siguen en `src/app/admin/casa/`. El panel visual del Hito 8A está en `/casa-admin`, fuera de ese grupo. No hereda `piu_session`. Para que esas páginas importen el servidor, la prueba de superficie pública necesita autorizar `src/app/casa-admin/` y el formulario `src/components/features/casa/admin/login-form.tsx`. Esa línea no se aplicó.

El selector vive solo en Casa. Muestra Casa PIÙ y, si el claim verificado es de Restaurant, también Restaurant PIÙ. El enlace a `/admin` aparece únicamente cuando `piu_session` ya es válida para el mismo uid. Casa no puede convertir esa cookie en `piu_casa_session`: Firebase exige un ID token para emitir la cookie, y el ingreso de Restaurant no lo conserva. Por eso entrar a Casa desde Restaurant pide la contraseña una vez, en `/casa-admin/login`, y ese formulario no llama a `/admin/session`. Integrar el selector dentro del panel de Restaurant modificaría `AdminFrame`; no se hizo.

`setCasaProductPrice` escribe el precio en la misma transacción que lee la membresía. Una revocación previa deja el precio como estaba. Las invitaciones viven en `branches/casa-piu/invitations/`, el id es el hash del token y la aceptación crea la membresía en la misma transacción. No envían correo ni escriben claims.

Cada prueba de emulador de Casa borra solo `branches/casa-piu` al empezar, así el orden de los archivos deja de importar. No borra colecciones raíz.

## Concurrencia de reservas Casa (validación 11C)

Importación de la carta Casa: procedimiento productivo y vista previa en [`casa-catalogo-importacion.md`](casa-catalogo-importacion.md); checklist de despliegue nocturno en [`../hitos/hito-12-despliegue-nocturno.md`](../hitos/hito-12-despliegue-nocturno.md).

`tests/casa-reservations.concurrency.emulator.test.mjs` mantiene aserciones estrictas: 10 simultáneas en 18h/19h y 25 simultáneas en el mismo slot 18:00 deben confirmarse las 25. En el emulador Firestore (corrida única, dic 2026), 10/10 pasó; 25/25 falló con **14 OK** y **11** `conflict/retry-exhausted`. No se flexibilizaron umbrales ni se reejecutaron pruebas de carga. Mitigación pendiente (Hito 12+): coordinación por fecha, reintentos transaccionales y capacidad operativa del slot.
