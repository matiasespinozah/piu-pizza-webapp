/**
 * Ancla las categorías y oculta las luces del header sin leer scrollY ni pelear con sticky.
 * Un sentinel justo encima de [data-menu-sticky] cruza la línea del header + franja de luces.
 */
let menuDocked = false

const lightBandPx = 56
const stickFallbackPx = 64

function readStickLinePx() {
  const sticky = document.querySelector<HTMLElement>("[data-menu-sticky]")
  if (!sticky) return stickFallbackPx + lightBandPx
  const top = Number.parseFloat(window.getComputedStyle(sticky).top)
  return (Number.isFinite(top) ? top : stickFallbackPx) + lightBandPx
}

function syncDockedFromSentinel() {
  const sentinel = document.querySelector<HTMLElement>("[data-menu-dock-sentinel]")
  if (!sentinel) return menuDocked
  menuDocked = sentinel.getBoundingClientRect().bottom <= readStickLinePx()
  return menuDocked
}

function getMenuDockedSnapshot() {
  return menuDocked
}

function subscribeMenuDock(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {}

  let observer: IntersectionObserver | null = null
  let raf = 0

  const setup = () => {
    const sentinel = document.querySelector<HTMLElement>("[data-menu-dock-sentinel]")
    if (!sentinel) {
      raf = window.requestAnimationFrame(setup)
      return
    }

    observer?.disconnect()
    const marginTop = readStickLinePx()

    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        const next = !entry.isIntersecting
        if (next !== menuDocked) {
          menuDocked = next
          onStoreChange()
        }
      },
      { root: null, rootMargin: `-${marginTop}px 0px 0px 0px`, threshold: 0 },
    )

    observer.observe(sentinel)
    const before = menuDocked
    syncDockedFromSentinel()
    if (menuDocked !== before) onStoreChange()
  }

  setup()

  return () => {
    if (raf !== 0) window.cancelAnimationFrame(raf)
    observer?.disconnect()
    observer = null
  }
}

function readMenuDockedForStore() {
  if (typeof window === "undefined") return false
  return getMenuDockedSnapshot()
}

export { readMenuDockedForStore, subscribeMenuDock }