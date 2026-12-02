"use client"

import { NavidadStarMark } from "@/components/features/menu/navidad-star-mark"
import { cn } from "cn"

type CategoryNavItem = {
  id: string
  name: string
  hasProducts: boolean
  count: number
}

type CategoryNavigationProps = {
  items: readonly CategoryNavItem[]
  activeId: string | null
  onSelect: (id: string) => void
  seasonal?: boolean
}

/** Chips con conteo por categoría; sin vista «toda la carta». */
function CategoryNavigation({ items, activeId, onSelect, seasonal = false }: CategoryNavigationProps) {
  function handleSelect(event: React.MouseEvent<HTMLButtonElement>, id: string) {
    onSelect(id)
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    event.currentTarget.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: reduce ? "auto" : "smooth",
    })
  }

  function renderChip(item: CategoryNavItem) {
    const active = item.id === activeId
    return (
      <li key={item.id} className="shrink-0 snap-start lg:snap-align-none">
        <button
          type="button"
          aria-pressed={active}
          onClick={(event) => handleSelect(event, item.id)}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-4xl border px-4 text-[0.9375rem] font-semibold whitespace-nowrap outline-none transition-[background-color,border-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive",
            active
              ? "border-olive bg-olive text-cream"
              : item.hasProducts
                ? "border-olive-soft text-olive hover:bg-olive-hover"
                : "border-olive-line text-olive-muted hover:bg-olive-hover hover:text-olive",
          )}
        >
          {seasonal ? (
            <NavidadStarMark
              pulse
              tone={active ? "cream" : "gold"}
              className="size-4 shrink-0"
              style={{ animationDelay: `${(item.id.length % 6) * 0.22}s` }}
            />
          ) : null}
          <span>{item.name}</span>
          <span
            className={cn(
              "font-label text-xs font-bold tabular-nums tracking-normal",
              active ? "text-cream/85" : "text-olive-muted",
            )}
          >
            {item.count}
          </span>
        </button>
      </li>
    )
  }

  return (
    <nav aria-label="Categorías de la carta">
      <ul
        className={cn(
          "flex snap-x snap-proximity items-center gap-2 overflow-x-auto py-2 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible lg:px-0 lg:py-3 [&::-webkit-scrollbar]:hidden",
          seasonal
            ? "carta-category-row px-1 pe-10 sm:pe-12"
            : "-mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0",
        )}
      >
        {items.map(renderChip)}
        <li aria-hidden className={seasonal ? "w-10 shrink-0 lg:hidden" : "w-2 shrink-0 lg:hidden"} />
      </ul>
    </nav>
  )
}

export { CategoryNavigation }
export type { CategoryNavItem }