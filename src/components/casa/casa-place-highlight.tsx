import casaPhoto from "@/assets/home/casa-piu.webp"
import { ResponsivePhoto } from "@/components/ui/responsive-photo"

function CasaPlaceHighlight() {
  return (
    <div className="relative mt-8 overflow-hidden rounded-2xl bg-olive sm:aspect-[16/9] lg:mt-10 lg:aspect-[2/1]">
      <div className="relative aspect-[16/9] w-full sm:absolute sm:inset-0 sm:aspect-auto">
        <ResponsivePhoto
          src={casaPhoto}
          small={casaPhoto}
          alt="Salón de Casa PIÙ: mesas, pastelería y el logo sobre la barra."
          fill
          placeholder="blur"
          sizes="(max-width: 640px) 100vw, 80vw"
          className="object-cover object-center"
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 bg-olive/80 px-6 py-5">
          <span className="h-1 w-12 bg-terracotta" />
          <span className="font-heading text-4xl leading-none font-extrabold tracking-[-0.04em] text-cream sm:text-5xl">
            Salón
          </span>
        </span>
      </div>
    </div>
  )
}

export { CasaPlaceHighlight }