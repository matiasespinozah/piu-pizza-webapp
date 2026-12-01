/** Estado de luces colapsadas en /carta: evita parpadeo cerca del umbral. */
let lightsCollapsedLatch = false

const expandMaxScrollY = 6
const stuckEpsilonPx = 1.5

function readStickyStickTopPx(sticky: HTMLElement) {
  const top = Number.parseFloat(window.getComputedStyle(sticky).top)
  return Number.isFinite(top) ? top : 64
}

function shouldHideFestiveLights() {
  if (typeof window === "undefined") return false

  const sticky = document.querySelector<HTMLElement>("[data-menu-sticky]")
  if (!sticky) return window.scrollY > 24

  const stickTop = readStickyStickTopPx(sticky)
  const barTop = sticky.getBoundingClientRect().top
  const anchored = barTop <= stickTop + stuckEpsilonPx

  if (!lightsCollapsedLatch) {
    lightsCollapsedLatch = anchored || window.scrollY > 32
  } else if (window.scrollY <= expandMaxScrollY) {
    lightsCollapsedLatch = false
  }

  return lightsCollapsedLatch
}

function getLightsCollapsedSnapshot() {
  return lightsCollapsedLatch
}

function subscribeCartaLightsScroll(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {}

  let raf = 0
  const onScroll = () => {
    if (raf !== 0) return
    raf = window.requestAnimationFrame(() => {
      raf = 0
      const before = lightsCollapsedLatch
      const next = shouldHideFestiveLights()
      if (next !== before) onStoreChange()
    })
  }

  window.addEventListener("scroll", onScroll, { passive: true })
  return () => {
    window.removeEventListener("scroll", onScroll)
    if (raf !== 0) window.cancelAnimationFrame(raf)
  }
}

function readLightsCollapsedForStore() {
  if (typeof window === "undefined") return false
  shouldHideFestiveLights()
  return getLightsCollapsedSnapshot()
}

export { readLightsCollapsedForStore, subscribeCartaLightsScroll }