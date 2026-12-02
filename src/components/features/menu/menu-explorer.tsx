"use client"

import * as React from "react"

import { CategoryNavigation, type CategoryNavItem } from "@/components/features/menu/category-navigation"
import { EmptyCategory } from "@/components/features/menu/empty-category"
import { MenuSearch } from "@/components/features/menu/menu-search"
import { ProductList } from "@/components/features/menu/product-list"
import { Container } from "@/components/ui/layout"
import { categoryEvent, searchEvent } from "@/lib/analytics/events"
import { trackEvent } from "@/lib/analytics/track"
import { searchProducts } from "@/lib/catalog/search"
import type { Category, Product } from "@/lib/catalog/types"

type MenuExplorerProps = {
  categories: readonly Category[]
  products: readonly Product[]
  seasonal?: boolean
}

function plateCountLabel(count: number) {
  if (count === 1) return "1 plato"
  return `${count} platos`
}

function scrollToMenuPanel(panel: HTMLElement | null) {
  if (!panel) return
  const sticky = document.querySelector<HTMLElement>("[data-menu-sticky]")
  const headerOffset = sticky?.offsetHeight ?? 0
  const siteHeader = sticky ? Number.parseFloat(window.getComputedStyle(sticky).top) || 64 : 64
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const top = panel.getBoundingClientRect().top + window.scrollY - headerOffset - siteHeader - 12
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" })
}

function MenuCategoryHeading({ name, count }: { name: string; count: number }) {
  return (
    <div className="mb-6 flex items-baseline justify-between gap-4 border-b border-olive-line pb-4">
      <h2 id="menu-panel-title" className="font-label text-[0.8125rem] font-semibold tracking-[0.16em] text-olive uppercase">
        {name}
      </h2>
      <p role="status" className="font-label text-xs font-semibold tracking-[0.12em] text-olive-muted uppercase">
        {plateCountLabel(count)}
      </p>
    </div>
  )
}

/** Estado local de la carta: categoría activa y búsqueda. Sin red. */
function MenuExplorer({ categories, products, seasonal = false }: MenuExplorerProps) {
  const panelRef = React.useRef<HTMLElement>(null)
  const shouldScroll = React.useRef(false)

  const navItems = React.useMemo<CategoryNavItem[]>(
    () =>
      categories.map((category) => {
        const count = products.filter((product) => product.categoryId === category.id).length
        return {
          id: category.id,
          name: category.name,
          hasProducts: count > 0,
          count,
        }
      }),
    [categories, products],
  )

  const defaultCategory = navItems.find((item) => item.count > 0) ?? navItems[0]
  const [activeId, setActiveId] = React.useState(defaultCategory?.id ?? null)
  const [query, setQuery] = React.useState("")

  const searching = query.trim().length > 0
  const activeItem = navItems.find((item) => item.id === activeId)
  const activeProducts = products.filter((product) => product.categoryId === activeId)
  const results = React.useMemo(() => (searching ? searchProducts(products, query) : []), [products, query, searching])

  React.useEffect(() => {
    if (!shouldScroll.current) return
    shouldScroll.current = false
    const frame = window.requestAnimationFrame(() => scrollToMenuPanel(panelRef.current))
    return () => window.cancelAnimationFrame(frame)
  }, [activeId])

  // Enlaces desde la Home: /carta#pastas abre esa categoría.
  React.useEffect(() => {
    function applyHash() {
      const slug = window.location.hash.slice(1)
      const match = slug ? categories.find((category) => category.slug === slug) : undefined
      if (match) setActiveId(match.id)
    }
    const timer = window.setTimeout(applyHash, 0)
    window.addEventListener("hashchange", applyHash)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("hashchange", applyHash)
    }
  }, [categories])

  // Lo que busca la gente en la carta, una vez que termina de escribir.
  React.useEffect(() => {
    if (!searching) return
    const timer = window.setTimeout(() => trackEvent(searchEvent(query, results.length)), 900)
    return () => window.clearTimeout(timer)
  }, [query, results.length, searching])

  function selectCategory(id: string) {
    if (id === activeId && query === "") return
    setQuery("")
    setActiveId(id)
    shouldScroll.current = true
    const item = navItems.find((candidate) => candidate.id === id)
    if (item) trackEvent(categoryEvent({ id: item.id, name: item.name }))
    const category = categories.find((entry) => entry.id === id)
    if (category) {
      const url = `${window.location.pathname}${window.location.search}#${category.slug}`
      window.history.replaceState(null, "", url)
    }
  }

  return (
    <>
      <Container className="pb-3 pt-1">
        <MenuSearch value={query} onChange={setQuery} />
      </Container>

      <div data-menu-dock-sentinel className="h-0 w-full shrink-0" aria-hidden />

      <div
        data-menu-sticky
        className="sticky top-[calc(env(safe-area-inset-top)+4rem)] z-30 border-b border-transparent bg-cream lg:static lg:border-b-0"
      >
        <Container>
          <CategoryNavigation
            items={navItems}
            activeId={searching ? null : activeId}
            onSelect={selectCategory}
            seasonal={seasonal}
          />
        </Container>
      </div>

      <Container className="min-h-[26rem] pt-6 pb-28 sm:pt-8 lg:pb-24">
        {searching ? (
          <section key="search" ref={panelRef} aria-labelledby="menu-panel-title">
            <MenuCategoryHeading name="Resultados" count={results.length} />
            {results.length > 0 ? (
              <ProductList products={results} />
            ) : (
              <div className="hero-rise max-w-[30rem] py-8">
                <p className="font-heading text-[clamp(1.5rem,5vw,2rem)] leading-[1.15] font-extrabold tracking-[-0.02em] text-olive">
                  No encontramos «{query.trim()}» en nuestra carta.
                </p>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="mt-4 inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-olive underline decoration-olive-soft underline-offset-4 outline-none hover:decoration-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive"
                >
                  Limpiar búsqueda
                </button>
              </div>
            )}
          </section>
        ) : activeItem ? (
          <section key={activeItem.id} ref={panelRef} aria-labelledby="menu-panel-title">
            <MenuCategoryHeading name={activeItem.name} count={activeProducts.length} />
            {activeProducts.length > 0 ? (
              <ProductList products={activeProducts} />
            ) : (
              <EmptyCategory
                categoryName={activeItem.name}
                backLabel={defaultCategory ? `Volver a ${defaultCategory.name}` : "Volver"}
                onBack={() => defaultCategory && selectCategory(defaultCategory.id)}
              />
            )}
          </section>
        ) : null}
      </Container>
    </>
  )
}

export { MenuExplorer }