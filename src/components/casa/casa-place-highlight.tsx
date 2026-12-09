import { CasaSimpleCarousel } from "@/components/casa/casa-simple-carousel"

const terrazaSlides = [
  {
    id: "terraza-1",
    src: "/terraza_casapiu.png",
    alt: "Terraza de Casa PIÙ con mesas para compartir pizzas y café.",
  },
  {
    id: "terraza-2",
    src: "/terraza_casapiu2.png",
    alt: "Segunda vista de la terraza de Casa PIÙ.",
  },
] as const

function CasaPlaceHighlight() {
  return (
    <div className="relative mt-8 overflow-hidden rounded-2xl bg-olive sm:aspect-[16/9] lg:mt-10 lg:aspect-[2/1]">
      <div className="relative aspect-[16/9] w-full sm:absolute sm:inset-0 sm:aspect-auto">
        <CasaSimpleCarousel slides={terrazaSlides} />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-start gap-2 bg-olive/80 px-6 py-5">
          <span className="h-1 w-12 bg-terracotta" />
          <span className="font-heading text-4xl leading-none font-extrabold tracking-[-0.04em] text-cream sm:text-5xl">Terraza</span>
        </span>
      </div>
    </div>
  )
}

export { CasaPlaceHighlight }