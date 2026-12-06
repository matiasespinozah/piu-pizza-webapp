# Importación de la carta Casa PIÙ

Fuente versionada: `data/catalog/carta_casa_piu.json` (`branchId: "casa-piu"`).  
Destino Firestore: **`branches/casa-piu/`** únicamente (`categories/`, `products/`, al final `catalog/public`).

## Alcance y garantías

| Qué | Dónde |
|-----|--------|
| Escribe la importación | `branches/casa-piu/**` |
| No toca | `categories/`, `products/`, `catalog/public` del **Restaurant** (raíz del proyecto) |
| Fotos en productos existentes | Si el producto ya tiene `imageUrl` válido bajo Storage Casa (`casa-products/…`), la importación **lo conserva** |
| Productos nuevos | Entran con `imageUrl: null` hasta subir foto en `/casa-admin/carta` |
| Categorías o productos que ya no vienen en el JSON | Se **desactivan** (`active: false`, `isVisible: false`), no se borran |

El plan valida **9 categorías** y **73 productos** publicables (`publish: true`). Las filas con `publish: false` no se escriben. En el **alta inicial** cada producto queda activo, visible y `availability: available`, aunque el JSON traiga agotado. En una **reimportación**, se conservan precio, foto en Storage Casa, visibilidad, disponibilidad y destacado que el personal haya cambiado en `/casa-admin/carta`; solo se actualizan nombre, descripción, categoría y orden desde el JSON. No se importan `imageUrl` del JSON.

**Aprobación emulador (dic 2026):** importación validada en `demo-piu-pizza` con publicación de `catalog/public` en la rama Casa. Lista para vista previa y corrida productiva según este documento.

## Comandos

### 1. Validar solo el JSON (sin Firestore)

No requiere emulador ni credenciales.

```bash
node --import ./tests/register-alias.mjs scripts/import-casa-catalog-run.mjs --solo-validar
```

### 2. Importar en emulador

```bash
node scripts/import-casa-catalog.mjs
```

Idempotente en el mismo emulador: actualiza documentos por id y vuelve a publicar `catalog/public`.

### 3. Vista previa productiva (solo lectura)

Compara el JSON con lo que hay hoy en `piu-pizza-cl`. **No escribe nada.**

Requisitos:

- Credenciales de aplicación (ADC), por ejemplo `gcloud auth application-default login`
- `PIU_FIREBASE_DATA=on`
- `PIU_CASA_CATALOG_PREVIEW_PRODUCTION=on` (o `PIU_CASA_CATALOG_IMPORT_PRODUCTION=on`)

```bash
export PIU_CASA_CATALOG_PREVIEW_PRODUCTION=on
node scripts/import-casa-catalog.mjs --produccion --vista-previa
```

Salida: resumen en consola (crear / actualizar / desactivar) + JSON con el detalle.  
Lecturas acotadas: como mucho **200** categorías y **200** productos en Casa (límite del importador).

### 4. Importar en producción

Solo en ventana acordada (p. ej. despliegue nocturno del Hito 12). Requiere:

```bash
export PIU_CASA_CATALOG_IMPORT_PRODUCTION=on
node scripts/import-casa-catalog.mjs --produccion
```

Al terminar, revalidar en el sitio `/casa/carta` y en `/casa-admin/carta`. No despliega reglas ni índices.

## Lógica resumida

1. `planCasaCatalogImport` — valida esquema y arma borradores.
2. `diffCasaCatalogImport` (vista previa) — compara con Firestore.
3. `importCasaCatalog(apply)` — escribe categorías y productos (`catalog-import-merge` en reimportación), desactiva sobrantes, **publica** `branches/casa-piu/catalog/public` en una transacción.

Los `variantHints` del JSON solo enriquecen la descripción (texto); no crean modificadores con precio.

## Archivos de código

- `src/lib/casa/catalog-import-plan.ts` — plan y flags de entorno
- `src/lib/casa/catalog-import-diff.ts` — diff para vista previa
- `src/lib/casa/catalog-import-merge.ts` — conserva ajustes del personal en reimportación
- `src/server/casa/catalog/import.ts` — lectura/escritura Admin SDK
- `scripts/import-casa-catalog.mjs` — envuelve emulador o producción
- `tests/casa-catalog-import.test.mjs` — plan sobre el JSON
- `tests/casa-catalog.emulator.test.mjs` — emulador + aislamiento Restaurant

## Errores frecuentes

| Síntoma | Causa |
|---------|--------|
| `Could not load the default credentials` | Falta ADC en vista previa o import productivo |
| `PIU_CASA_CATALOG_PREVIEW_PRODUCTION=on` | Falta al usar `--produccion --vista-previa` |
| `Se esperaban 9 categorías…` | JSON incompleto o `publish` incorrecto |
| Conteos raros en preview | Primera import: todo aparece como «crear» |

## Relación con el catálogo del Restaurant

Ver `docs/arquitectura/catalogo.md`. La importación Casa **no** usa `scripts/import-catalog.mjs` ni `data/catalog/piu-catalogo-fudo.json`.