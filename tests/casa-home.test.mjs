import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { casaCafeteriaProducts } from "@/lib/casa/catalog/suggestions"
import { readCasaLocalPreviewMenu } from "@/lib/casa/catalog/local-preview"
import { casaPreviewEnabled } from "@/lib/casa/preview"
import { casaPublicProfile } from "@/lib/casa/public"
import { casaBranchSnapshot } from "@/lib/casa/state"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

const pages = ["src/app/casa/page.tsx", "src/app/casa/carta/page.tsx", "src/app/casa/reservas/page.tsx", "src/app/casa/layout.tsx"]
const views = ["src/components/casa/casa-home.tsx", "src/components/casa/casa-header.tsx", "src/components/casa/casa-footer.tsx", "src/components/casa/casa-closed.tsx"]

test("la preview no se enciende en producción ni con el acceso a datos real", () => {
  assert.equal(casaPreviewEnabled({ NODE_ENV: "production", PIU_CASA_PREVIEW: "on" }), false)
  assert.equal(casaPreviewEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on", PIU_FIREBASE_DATA: "on" }), false)
  assert.equal(casaPreviewEnabled({ NODE_ENV: "development" }), false)
  assert.equal(casaPreviewEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "1" }), false)
  assert.equal(casaPreviewEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on" }), true)
})

test("la ficha pública es la de Casa y el local sigue apagado", () => {
  const casa = casaPublicProfile()
  assert.equal(casa.street, "Av. Santa Rosa 63")
  assert.equal(casa.hours.some((row) => row.hours.includes("17:00")), true)
  assert.equal(casa.whatsappHref.includes("56927214013"), true)
  assert.equal(casa.whatsappHref.includes("56928873619"), false)
  assert.equal(casa.instagramHref.includes("casapiu.cl"), true)
  assert.equal(casaBranchSnapshot().status, "disabled")
  assert.equal(casaBranchSnapshot().publicSite, false)
})

test("las páginas de Casa no consultan datos ni enlazan al local de Restaurant", () => {
  const bundled = [...pages, ...views].map((path) => text(path)).join("\n")
  for (const forbidden of ["getPublicCatalog", "getChefSuggestions", "getPublicWeek", "getDb", "@/server/reservations", "@/lib/firebase/model", "cocina-piu", "interior-lugar", "terraza-lugar"]) {
    assert.equal(bundled.includes(forbidden), false, forbidden)
  }
  assert.equal(bundled.includes('href="/reservas"'), false)
  assert.equal(bundled.includes('href="/carta"'), false)
  assert.equal(bundled.includes('href="/#inicio"'), false)
  assert.equal(bundled.includes('href="/casa/carta"'), true)
  assert.equal(bundled.includes('href="/casa/reservas"'), true)
  assert.match(text("src/app/casa/reservas/page.tsx"), /reservation-layout/)
  assert.match(text("src/app/casa/reservas/page.tsx"), /CasaReservationHeader/)
  assert.equal(bundled.includes('"/nosotros"'), true)
  assert.match(text("src/app/sitemap.ts"), /casaPublicSiteEnabled/)
  assert.match(text("src/app/casa/layout.tsx"), /casaPublicSiteEnabled/)
  assert.match(text("src/app/casa/layout.tsx"), /redirect\("\/"\)/)
})

test("la carta local de preview trae productos de Cafetería para el inicio", () => {
  const menu = readCasaLocalPreviewMenu()
  const highlighted = casaCafeteriaProducts(menu.products)
  assert.ok(highlighted.length >= 1)
  assert.equal(highlighted.every((product) => product.categoryId === "cafeteria"), true)
})

test("el hero de Casa usa el carrusel con las fotos en public", () => {
  const carousel = text("src/components/casa/casa-hero-carousel.tsx")
  assert.match(carousel, /exterior_casapiu/)
  assert.match(carousel, /roll_casapiu_desktop/)
  assert.equal(text("src/components/casa/casa-hero.tsx").includes("CasaHeroCarousel"), true)
})

test("el inicio de Casa destaca solo la categoría Cafetería", () => {
  const products = [
    { id: "a", categoryId: "pizzeria-clasica", name: "Pizza" },
    { id: "b", categoryId: "cafeteria", name: "Combo" },
    { id: "c", categoryId: "cafeteria", name: "Promo" },
  ]
  const highlighted = casaCafeteriaProducts(products)
  assert.equal(highlighted.length, 2)
  assert.equal(highlighted.every((product) => product.categoryId === "cafeteria"), true)
  const rail = text("src/components/casa/casa-chef-suggestions.tsx")
  assert.match(rail, /Cafetería/)
  assert.doesNotMatch(rail, /Sugerencias del chef/)
})

test("Restaurant no importa la vista de Casa", () => {
  for (const path of ["src/app/page.tsx", "src/app/carta/page.tsx", "src/app/reservas/page.tsx", "src/app/nosotros/page.tsx", "src/components/features/site-header.tsx", "src/components/features/layout/site-footer.tsx"]) {
    const source = text(path)
    assert.equal(source.includes("@/components/casa"), false, path)
    assert.equal(source.includes("@/app/casa"), false, path)
  }
})
