import { Fraunces } from "next/font/google"
import Image, { getImageProps } from "next/image"
import Link from "next/link"
import { CalendarIcon, ChevronDownIcon, UtensilsCrossedIcon } from "lucide-react"

import casaDesktop from "@/assets/home/casa-piu-desktop.webp"
import casaMobile from "@/assets/home/casa-piu-mobile.webp"
import casaPhoto from "@/assets/home/casa-piu.webp"
import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { VisitSection } from "@/components/features/home/visit-section"
import { Reveal } from "@/components/features/home/reveal"
import { Button } from "@/components/ui/button"
import { Container, Section } from "@/components/ui/layout"
import { Eyebrow, Heading, Text } from "@/components/ui/typography"
import { visitVenues } from "@/lib/site"

const editorial = Fraunces({
  subsets: ["latin"],
  style: "italic",
  weight: "500",
  display: "swap",
})

const casa = visitVenues.find((venue) => venue.id === "casa")

const heroAlt = "Casa PIÙ: mesas, luces y el salón para compartir."

function CasaHeroPhoto() {
  const common = { alt: heroAlt, sizes: "100vw" }
  const { props: desktop } = getImageProps({ ...common, src: casaDesktop })
  const { props: mobile } = getImageProps({ ...common, src: casaMobile, priority: true })

  return (
    <picture>
      <source media="(min-width: 768px)" sizes={desktop.sizes} srcSet={desktop.srcSet || desktop.src} />
      <img
        {...mobile}
        alt={heroAlt}
        className="absolute inset-0 size-full object-cover object-[center_40%] md:object-[center_52%]"
      />
    </picture>
  )
}

function CasaHome() {
  return (
    <div className="bg-cream">
      <CasaHeader page="home" />
      <CasaVisitMeter surface="casa-home" />
      <main>
        <section id="inicio" className="relative scroll-mt-0 bg-olive pt-[calc(env(safe-area-inset-top)+4rem)] md:overflow-hidden md:pt-0">
          <div className="hero-mobile-shot relative aspect-[941/1430] w-full overflow-hidden md:absolute md:inset-[-2px] md:aspect-auto md:h-auto">
            <CasaHeroPhoto />
            <div className="hero-mobile-overlay pointer-events-none absolute inset-0 md:hidden" aria-hidden />
            <div className="hero-scrim pointer-events-none absolute inset-0 hidden md:block" aria-hidden />
          </div>

          <div className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+4rem)] z-10 flex aspect-[941/1430] flex-col items-center px-3 pt-6 text-center sm:px-5 md:relative md:inset-auto md:aspect-auto md:h-[clamp(20rem,46vw,calc(100svh-8rem))] md:items-start md:justify-center md:px-8 md:pt-24 md:pb-14 md:text-left">
            <div className="flex w-full min-w-0 flex-col items-center md:max-w-[34rem] md:items-start md:translate-x-[4vw] lg:translate-x-[5vw]">
              <div className="hero-rise hero-rise-1 flex items-center justify-center gap-3 md:hidden">
                <span className="h-px w-6 bg-terracotta-soft" aria-hidden />
                <Eyebrow className="text-terracotta-soft">Casa PIÙ</Eyebrow>
                <span className="h-px w-6 bg-terracotta-soft" aria-hidden />
              </div>
              <p className="hero-rise hero-rise-2 mt-3 hidden font-label text-[0.68rem] font-semibold tracking-[0.2em] text-cream uppercase sm:text-xs md:block">
                Pizzas y cafetería
              </p>
              <h1
                className={`${editorial.className} hero-title hero-rise hero-rise-3 mt-3 w-full min-w-0 overflow-visible pb-[0.14em] text-[clamp(1.35rem,6.6vw,1.85rem)] leading-[1.28] font-medium tracking-[-0.03em] md:mt-4 md:text-[clamp(1.7rem,3.4vw,3.05rem)] md:leading-[1.22] md:tracking-[-0.015em]`}
              >
                Un lugar para
                <br />
                compartir.
              </h1>
              <div className="absolute inset-x-4 bottom-3 flex justify-center sm:inset-x-5 md:static md:inset-auto md:bottom-auto md:justify-start">
                <div className="hero-rise hero-rise-5 flex w-full max-w-[22rem] items-stretch justify-center gap-2 sm:max-w-[24rem] md:mt-5 md:w-auto md:max-w-none md:flex-col md:items-start lg:flex-row lg:items-center lg:gap-3">
                  <Button asChild variant="accent" size="md" className="h-11 min-w-0 flex-1 rounded-lg px-2 text-[0.75rem] shadow-tactile min-[380px]:px-3 min-[380px]:text-[0.8125rem] md:h-12 md:w-auto md:flex-none md:px-6 md:text-base">
                    <Link href="/casa/reservas">
                      <CalendarIcon aria-hidden />
                      Reservar una mesa
                    </Link>
                  </Button>
                  <Button asChild variant="primary" size="md" className="h-11 min-w-0 flex-1 rounded-lg px-2 text-[0.75rem] shadow-tactile min-[380px]:px-3 min-[380px]:text-[0.8125rem] md:h-12 md:w-auto md:flex-none md:px-6 md:text-base">
                    <Link href="/casa/carta">
                      <UtensilsCrossedIcon aria-hidden />
                      Ver la carta
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
          <Link
            href="/casa#carta"
            className="hero-cue absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[calc(2rem+4vw)] z-10 hidden size-11 items-center justify-center text-cream outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream md:inline-flex lg:left-[calc(2rem+5vw)]"
            aria-label="Bajar a la siguiente sección"
          >
            <ChevronDownIcon className="hero-cue-icon size-6" aria-hidden />
          </Link>
        </section>

        <Section id="carta" spacing="sm" className="scroll-mt-24 bg-cream">
          <Container>
            <Reveal className="grid items-center gap-6 md:grid-cols-2 md:gap-10">
              <div>
                <Eyebrow className="text-terracotta">La carta</Eyebrow>
                <Heading as="h2" size="h2" className="mt-4 max-w-[34rem]">
                  Pizzas y cafetería, para pasar un rato.
                </Heading>
                <Text className="mt-3 max-w-md">La carta de Casa PIÙ, con lo que se sirve en Av. Santa Rosa.</Text>
                <Button asChild variant="secondary" size="lg" className="mt-5 w-full sm:w-auto">
                  <Link href="/casa/carta">Ver la carta</Link>
                </Button>
              </div>
              <div className="overflow-hidden rounded-2xl">
                <Image src={casaPhoto} alt="Salón de Casa PIÙ." sizes="(min-width: 768px) 40vw, 100vw" className="aspect-[4/3] w-full object-cover" />
              </div>
            </Reveal>
          </Container>
        </Section>

        <Section id="reservas" spacing="sm" surface="olive" className="scroll-mt-24">
          <Container>
            <Reveal className="flex flex-col items-start gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
              <div className="max-w-[34rem]">
                <Eyebrow className="text-terracotta-soft">Reservas</Eyebrow>
                <Heading as="h2" size="h2" className="mt-3 text-cream">
                  Tu mesa te espera.
                </Heading>
                <Text className="mt-3 max-w-md text-cream">
                  {casa?.hoursNote ?? "Escríbenos para coordinar tu visita."}
                </Text>
              </div>
              <Button asChild variant="accent" size="lg" className="w-full shrink-0 sm:w-auto">
                <Link href="/casa/reservas">
                  <CalendarIcon aria-hidden />
                  Reservar una mesa
                </Link>
              </Button>
            </Reveal>
          </Container>
        </Section>

        <VisitSection />
      </main>
      <CasaFooter />
    </div>
  )
}

export { CasaHome }