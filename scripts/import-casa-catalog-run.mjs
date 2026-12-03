import { importCasaCatalog } from "@/server/casa/catalog/import"

const validateOnly = process.argv.includes("--solo-validar")
const preview = process.argv.includes("--vista-previa")
const mode = preview ? "preview" : validateOnly ? "validate" : "apply"
const result = await importCasaCatalog(process.env, mode)

if (preview && result.diff) {
  const { diff, reads, plan: counts } = result
  console.log("── Vista previa Casa PIÙ (solo lectura) ──")
  console.log(`Lecturas Firestore: ${reads.categories} categorías, ${reads.products} productos en branches/casa-piu/`)
  console.log(`Plan JSON: ${counts.categories} categorías, ${counts.products} productos publicables`)
  console.log("Restaurant: sin cambios (rutas raíz catalog/, categories/, products/).")
  console.log("")
  console.log(
    `Categorías → crear ${diff.totals.categoriesCreate}, actualizar ${diff.totals.categoriesUpdate}, desactivar ${diff.totals.categoriesDeactivate}`,
  )
  console.log(
    `Productos → crear ${diff.totals.productsCreate}, actualizar ${diff.totals.productsUpdate}, desactivar ${diff.totals.productsDeactivate}`,
  )
  console.log(`Fotos: ${diff.products.photosPreserved} se conservan; ${diff.products.photosCleared} quedarán sin foto válida.`)
  const sample = (rows, label) => {
    if (rows.length === 0) return
    console.log(`\n${label} (máx. 12):`)
    for (const row of rows.slice(0, 12)) console.log(`  · ${row.id} — ${row.name}`)
    if (rows.length > 12) console.log(`  … y ${rows.length - 12} más`)
  }
  sample(diff.categories.create, "Categorías nuevas")
  sample(diff.categories.update.map((row) => ({ id: row.id, name: `${row.name} (${row.changes.join(", ")})` })), "Categorías a actualizar")
  sample(diff.categories.deactivate, "Categorías a desactivar")
  sample(diff.products.create, "Productos nuevos")
  sample(
    diff.products.update.map((row) => ({
      id: row.id,
      name: `${row.name} (${row.changes.join(", ")}${row.keepsPhoto ? ", foto conservada" : ""})`,
    })),
    "Productos a actualizar",
  )
  sample(diff.products.deactivate, "Productos a desactivar")
  console.log("")
}

console.log(JSON.stringify(result, null, 2))