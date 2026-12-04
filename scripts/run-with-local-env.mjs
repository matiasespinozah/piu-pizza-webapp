import { readFileSync, existsSync } from "node:fs"
import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const envPath = join(root, ".env.local")
const examplePath = join(root, "scripts", "local-emulator.env.example")

function loadEnvFile(path, { overwrite = false } = {}) {
  if (!existsSync(path)) return
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    const value = trimmed.slice(eq + 1).trim()
    if (overwrite || !(key in process.env)) process.env[key] = value
  }
}

// Web config desde .env.local; emulador demo siempre gana (mismo criterio que admin-auth.md).
loadEnvFile(envPath)
loadEnvFile(examplePath, { overwrite: true })

const [, , ...args] = process.argv
if (args.length === 0) {
  console.error("Uso: node scripts/run-with-local-env.mjs <comando> [args…]")
  process.exit(1)
}

const [command, ...rest] = args
const spawnArgs =
  command === "next"
    ? { file: process.execPath, argv: [join(root, "node_modules", "next", "dist", "bin", "next"), ...rest] }
    : { file: command, argv: rest }
const child = spawn(spawnArgs.file, spawnArgs.argv, {
  stdio: "inherit",
  env: process.env,
  cwd: root,
})

child.on("exit", (code) => process.exit(code ?? 1))