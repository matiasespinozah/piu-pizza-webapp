/** Unidades del tramo que se repite verticalmente; el ancho se escala al de la franja. */
const tileWidth = 28
const tileHeight = 260
const waveSeconds = 4.2

type Point = { x: number; y: number }

const wire = { p0: { x: 3, y: 0 }, p1: { x: 9, y: 70 }, p2: { x: 27, y: 168 }, p3: { x: 3, y: tileHeight } }

function bezier(t: number): Point {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * wire.p0.x + b * wire.p1.x + c * wire.p2.x + d * wire.p3.x,
    y: a * wire.p0.y + b * wire.p1.y + c * wire.p2.y + d * wire.p3.y,
  }
}

const n = (value: number) => value.toFixed(1)

/** La ola baja por el cable: cada luz se enciende un poco después de la anterior y empalma con el tramo siguiente. */
function delayFor(t: number, index: number) {
  const jitter = (((index * 37) % 7) - 3) * 0.05
  return n((t - 1) * waveSeconds + jitter)
}

function led(point: Point, t: number, index: number) {
  const x = n(point.x)
  const y = n(point.y)
  return `<circle cx="${x}" cy="${y}" r="1.9" fill="#8a6a2f"/><g class="l" style="animation-delay:${delayFor(t, index)}s"><circle cx="${x}" cy="${y}" r="8.5" fill="url(#g)"/><circle cx="${x}" cy="${y}" r="2.2" fill="#ffb21f"/><circle cx="${x}" cy="${y}" r="1.1" fill="#fff6dc"/></g>`
}

function buildGarlandSvg() {
  const lights: string[] = []
  const count = 13
  for (let index = 0; index < count; index += 1) {
    const t = (index + 0.5) / count + (((index * 53) % 5) - 2) * 0.006
    lights.push(led(bezier(t), t, index))
  }

  const drops = [0.3, 0.64].map((t, index) => {
    const start = bezier(t)
    const length = index === 0 ? 15 : 21
    const end = { x: start.x + 1.2, y: start.y + length }
    const strand = `<path d="M ${n(start.x)} ${n(start.y)} Q ${n(start.x - 0.8)} ${n(start.y + length / 2)} ${n(end.x)} ${n(end.y)}" stroke="#23241a" stroke-width="0.9" fill="none"/>`
    return strand + led(end, t + 0.03, 20 + index)
  })

  const { p0, p1, p2, p3 } = wire
  const mainWire = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`
  const twist = `M ${p0.x} ${p0.y} C ${p1.x + 2} ${p1.y + 6} ${p2.x - 1.5} ${p2.y + 5} ${p3.x} ${p3.y}`

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tileWidth} ${tileHeight}" width="${tileWidth}" height="${tileHeight}">`,
    "<style>.l{animation:t ",
    `${waveSeconds}s ease-in-out infinite;opacity:.08}`,
    "@keyframes t{0%,100%{opacity:.08}14%{opacity:1}42%{opacity:1}58%{opacity:.08}}",
    "@media (prefers-reduced-motion:reduce){.l{animation:none;opacity:.85}}</style>",
    '<defs><radialGradient id="g"><stop offset="0" stop-color="#ffc23a" stop-opacity=".95"/><stop offset=".4" stop-color="#ff9a1a" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient></defs>',
    `<path d="${mainWire}" stroke="#23241a" stroke-width="1.3" fill="none"/>`,
    `<path d="${twist}" stroke="#3b3a27" stroke-width="0.8" stroke-opacity=".75" fill="none"/>`,
    `<rect x="1.4" y="-1.6" width="3.2" height="3.2" rx="0.8" fill="#23251a"/>`,
    ...drops,
    ...lights,
    "</svg>",
  ].join("")
}

const garlandImage = `url("data:image/svg+xml,${encodeURIComponent(buildGarlandSvg())}")`

/** Guirnaldas de luces cálidas a ambos lados de la carta, a lo largo de todo el scroll. */
function CartaSideGarlands() {
  const strip = "absolute inset-y-0 w-5 bg-repeat-y [background-size:100%_auto] sm:w-7 lg:w-8"
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+7.6rem)] bottom-6 z-20"
    >
      <div className="relative mx-auto h-full max-w-[1290px]">
        <span className={`${strip} left-0.5 sm:left-1`} style={{ backgroundImage: garlandImage }} />
        <span
          className={`${strip} right-0.5 -scale-x-100 sm:right-1`}
          style={{ backgroundImage: garlandImage, backgroundPositionY: "46%" }}
        />
      </div>
    </div>
  )
}

export { CartaSideGarlands }
