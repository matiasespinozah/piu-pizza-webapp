import { Fraunces } from "next/font/google"

import interior from "@/assets/about/interior-nosotros.webp"
import interiorSmall from "@/assets/about/interior-nosotros-1200.webp"
import { Badge } from "@/components/ui/badge"
import { Container } from "@/components/ui/layout"
import { ResponsivePhoto } from "@/components/ui/responsive-photo"
import { Display, Eyebrow, Lead, Text } from "@/components/ui/typography"
import { cn } from "cn"

const editorial = Fraunces({
  subsets: ["latin"],
  style: "italic",
  weight: "500",
  display: "swap",
})

const cues = ["Maipú", "Pizza & dolce", "Familia", "Artesanal"] as const

function AboutHero() {
  return (
    <section aria-labelledby="about-hero-title" className="border-b border-olive-line bg-surface-raised">
      <Container className="pt-6 pb-10 sm:pt-10 sm:pb-12 lg:pt-14 lg:pb-16">
        <div className="grid gap-8 md:grid-cols-12 md:items-end md:gap-x-10 lg:gap-x-12">
          <div className="order-2 flex flex-col md:order-1 md:col-span-5 lg:col-span-5">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-terracotta" aria-hidden />
              <Eyebrow className="text-terracotta">Nuestra historia</Eyebrow>
            </div>
            <Display id="about-hero-title" className="mt-4 text-olive md:max-w-[11ch]">
              Quiénes somos
            </Display>
            <p
              className={cn(
                editorial.className,
                "mt-4 max-w-[22rem] text-[clamp(1.25rem,4.2vw,1.65rem)] leading-[1.35] text-olive-strong md:max-w-[26rem]",
              )}
            >
              Felipe y Camila, y un sueño que nació en la cocina de nuestra casa.
            </p>
            <Lead className="mt-5 max-w-[34rem] text-olive-muted md:text-lg">
              Somos una familia detrás de PIÙ Pizza &amp; Dolce: pizzas de masa madre, pastelería artesanal y un local de
              barrio en Primera Transversal, Maipú.
            </Lead>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="En pocas palabras">
              {cues.map((label) => (
                <li key={label}>
                  <Badge variant="outline" size="sm">
                    {label}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>

          <figure className="order-1 md:order-2 md:col-span-7 md:col-start-6 lg:col-span-7 lg:col-start-6">
            <div className="-mx-4 overflow-hidden border-y border-olive-line bg-olive sm:mx-0 sm:rounded-2xl sm:border sm:shadow-lift">
              <ResponsivePhoto
                src={interior}
                small={interiorSmall}
                alt="Interior de PIÙ: mesas, mesón y el logo junto a la barra."
                priority
                placeholder="blur"
                sizes="(max-width: 768px) 100vw, 52vw"
                className="h-auto w-full object-cover"
              />
            </div>
            <figcaption className="mt-3 px-4 text-sm leading-snug text-olive-muted sm:px-0">
              Nuestro salón en Maipú — donde todo sigue tomando forma.
            </figcaption>
          </figure>
        </div>

        <article className="mt-10 rounded-2xl border border-olive-line bg-cream p-5 shadow-tactile sm:p-6 md:mt-12 md:grid md:grid-cols-12 md:gap-8 lg:p-8">
          <div className="md:col-span-4 lg:col-span-3">
            <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-2">
              <span className="hidden h-10 w-0.5 shrink-0 rounded-full bg-terracotta md:block" aria-hidden />
              <Eyebrow className="text-terracotta">La casa</Eyebrow>
            </div>
            <p className="mt-2 font-label text-xs font-semibold tracking-[0.12em] text-olive-muted uppercase">Desde Maipú</p>
          </div>
          <Text className="mt-4 md:col-span-8 md:mt-0 lg:col-span-9">
            Todo partió durante la pandemia, cuando Felipe comenzó a preparar pizzas para amigos y conocidos, con un horno
            convencional, apenas $50.000 y muchas ganas de aprender. Lo que empezó como algo pequeño fue creciendo, y con
            ello también las ganas de llevar nuestras pizzas a otro nivel.
          </Text>
        </article>
      </Container>
    </section>
  )
}

export { AboutHero }