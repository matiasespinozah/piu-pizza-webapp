import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const firebaseBin = require.resolve("firebase-tools/lib/bin/firebase.js")

const validateOnly = process.argv.includes("--solo-validar")
const preview = process.argv.includes("--vista-previa")
const production = process.argv.includes("--produccion")
const project = production ? "piu-pizza-cl" : process.env.PIU_CASA_CATALOG_PROJECT || "demo-piu-pizza"

if (production && preview && process.env.PIU_CASA_CATALOG_PREVIEW_PRODUCTION !== "on" && process.env.PIU_CASA_CATALOG_IMPORT_PRODUCTION !== "on") {
  console.error("Vista previa en producción: exporta PIU_CASA_CATALOG_PREVIEW_PRODUCTION=on (solo lectura)")
  process.exit(1)
}
if (production && !preview && !validateOnly && process.env.PIU_CASA_CATALOG_IMPORT_PRODUCTION !== "on") {
  console.error("Para importar en producción exporta PIU_CASA_CATALOG_IMPORT_PRODUCTION=on")
  process.exit(1)
}

const runArgs = ["--import", "./tests/register-alias.mjs", "scripts/import-casa-catalog-run.mjs"]
if (validateOnly) runArgs.push("--solo-validar")
if (preview) runArgs.push("--vista-previa")

const env = {
  ...process.env,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
  GOOGLE_CLOUD_PROJECT: project,
  GCLOUD_PROJECT: project,
  ...(production
    ? {
        FIRESTORE_EMULATOR_HOST: "",
        FIREBASE_AUTH_EMULATOR_HOST: "",
        PIU_FIREBASE_DATA: "on",
        ...(preview && process.env.PIU_CASA_CATALOG_IMPORT_PRODUCTION !== "on"
          ? { PIU_CASA_CATALOG_PREVIEW_PRODUCTION: "on" }
          : { PIU_CASA_CATALOG_IMPORT_PRODUCTION: "on" }),
      }
    : { PIU_FIREBASE_DATA: "on" }),
}

const innerFlags = `${validateOnly ? " --solo-validar" : ""}${preview ? " --vista-previa" : ""}`
const inner = `node --import ./tests/register-alias.mjs scripts/import-casa-catalog-run.mjs${innerFlags}`
const result = production
  ? spawnSync(process.execPath, runArgs, { stdio: "inherit", env })
  : spawnSync(process.execPath, [firebaseBin, "emulators:exec", "--only", "firestore", "--project", project, inner], {
      stdio: "inherit",
      env,
    })

process.exit(result.status ?? 1)