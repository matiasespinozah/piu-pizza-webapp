/**
 * Medición rápida en producción local (next start) con red 4G simulada vía Lighthouse.
 * Uso: PORT=3020 node scripts/measure-mobile-perf.mjs
 * (Arranca antes: pnpm build && PORT=3020 pnpm start — sin emulador para números estables.)
 */
import { spawnSync } from "node:child_process"

const port = process.env.PORT || "3020"
const base = `http://127.0.0.1:${port}`
const paths = ["/experiencias", "/restaurante", "/carta"]

function probe() {
  try {
    const result = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", `${base}/restaurante`], { encoding: "utf8" })
    return result.stdout?.trim() === "200"
  } catch {
    return false
  }
}

if (!probe()) {
  console.error(`No hay servidor en ${base}. Ejecuta: pnpm build && PORT=${port} pnpm start`)
  process.exit(1)
}

for (const path of paths) {
  const url = `${base}${path}`
  console.error(`\nLighthouse (móvil simulado, caché fría) → ${url}`)
  const args = [
    url,
    "--only-categories=performance",
    "--form-factor=mobile",
    "--screenEmulation.mobile",
    "--throttling-method=simulate",
    "--preset=desktop",
    "--quiet",
    "--chrome-flags=--headless=new --incognito",
    "--output=json",
    "--output-path=stdout",
  ]
  const result = spawnSync("npx", ["--yes", "lighthouse@12", ...args], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    shell: process.platform === "win32",
  })
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || "Lighthouse falló")
    continue
  }
  try {
    const report = JSON.parse(result.stdout)
    const perf = report.categories?.performance
    const fcp = report.audits?.["first-contentful-paint"]?.displayValue
    const lcp = report.audits?.["largest-contentful-paint"]?.displayValue
    const tbt = report.audits?.["total-blocking-time"]?.displayValue
    const score = perf?.score != null ? Math.round(perf.score * 100) : "—"
    console.log(`${path}\tscore=${score}\tFCP=${fcp ?? "—"}\tLCP=${lcp ?? "—"}\tTBT=${tbt ?? "—"}`)
  } catch {
    console.error("No se pudo leer el informe JSON de Lighthouse.")
  }
}