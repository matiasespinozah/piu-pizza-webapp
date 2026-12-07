# Hito 12 — Checklist de despliegue nocturno

Lista de verificación antes y durante una ventana nocturna hacia `main` / producción (`piu-pizza-cl`, App Hosting). Ajustar según lo que entre en el release concreto.

Para activar Casa en producción (carta, reservas, correos y respaldos) sin tocar Restaurant, ver [`casa-activacion-operativa-12d.md`](./casa-activacion-operativa-12d.md).

## Previa (día del deploy, sin escribir en producción)

- [ ] CI en verde en `develop` (lint, tipos, build, tests acordados).
- [ ] `CHANGELOG.md` y versión alineados si el release lo exige.
- [ ] Modo mantenimiento: dueño sabe si se activará `PIU_MAINTENANCE_MODE=on` (ver Hito 12A).
- [ ] **Carta Casa PIÙ — validar JSON:**  
  `node --import ./tests/register-alias.mjs scripts/import-casa-catalog-run.mjs --solo-validar`
- [ ] **Carta Casa PIÙ — vista previa productiva (solo lectura):**  
  `export PIU_CASA_CATALOG_PREVIEW_PRODUCTION=on`  
  `node scripts/import-casa-catalog.mjs --produccion --vista-previa`  
  Revisar crear / actualizar / desactivar y que las fotos existentes figuren como conservadas.  
  Procedimiento completo: [`docs/arquitectura/casa-catalogo-importacion.md`](../arquitectura/casa-catalogo-importacion.md).
- [ ] Confirmar que el diff de Casa no menciona rutas del Restaurant (`catalog/public` raíz, `products/` raíz).

## Ventana nocturna

- [ ] Merge `develop` → `main` con CI en verde.
- [ ] App Hosting despliega desde `main` (verificar en consola Firebase).
- [ ] (Si aplica) **Importar carta Casa en producción:**  
  `export PIU_CASA_CATALOG_IMPORT_PRODUCTION=on`  
  `node scripts/import-casa-catalog.mjs --produccion`  
  Solo después de revisar la vista previa y con credenciales ADC.
- [ ] Probar `/casa/carta` y `/restaurante/carta` (o `/carta`): Restaurant intacto, Casa con ítems esperados.
- [ ] Probar flujos críticos: reservas Restaurant, selector `/experiencias`, admin login.
- [ ] Desactivar mantenimiento si se usó.
- [ ] Revisar facturación / errores en consola (primeros 30 min).

## Post-deploy

- [ ] Anotar en CHANGELOG la versión publicada si corresponde.
- [ ] Registrar resultado de la import Casa (conteos create/update/deactivate) en el hilo interno del deploy.

## Pendientes conocidos (no bloquean solo carta)

- Concurrencia de reservas Casa en emulador: ver nota en `docs/arquitectura/multisucursal.md` (Hito 12+).
- Separación completa de métricas de visita Casa vs Restaurant en producción.