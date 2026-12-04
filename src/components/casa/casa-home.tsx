import { Fraunces } from "next/font/google"
import Link from "next/link"
import { ChevronDownIcon } from "lucide-react"

import { Reveal } from "@/components/features/home/reveal"
import { VisitLocationCard } from "@/components/features/home/visit-location-card"
import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { Button } from "@/components/ui/button"
import { Container, Section } from "@/components/ui/layout"
import { Eyebrow, Heading, Text } from "@/components/ui/typography"
import { casaPublicProfile } from "@/lib/casa/public"

const editorial = Fraunces({ subsets: ["latin"], style: "italic", weight: "500", display: "swap" })

function CasaHome() {
  const casa = casaPublicProfile()

  return (
    <div className="bg-cream">
      <CasaVisitMeter surface="casa-home" />
      <CasaHeader />
      <div className="overflow-x-clip">
        <main>
          <section id="inicio" className="relative scroll-mt-0 bg-olive pt-[calc(env(safe-area-inset-top)+4rem)] text-cream md:pt-0">
            <p className="px-5 pt-4 text-center text-sm text-cream/80 sm:px-6 md:pt-20">
              Vista previa local. Casa PIÙ sigue deshabilitada y esta página no está publicada.
            </p>
            <div className="mx-auto flex min-h-[70svh] w-full max-w-[1440px] flex-col justify-end px-5 pb-10 sm:px-6 md:h-[clamp(20rem,46vw,calc(100svh-8rem))] md:justify-center md:px-8 md:pb-14">
              <div className="md:max-w-[34rem] md:translate-x-[4vw] lg:translate-x-[5vw]">
                <Eyebrow className="casa-hero-rise casa-hero-rise-1 text-terracotta-soft">Casa PIÙ</Eyebrow>
                <h1
                  className={`${editorial.className} casa-hero-rise casa-hero-rise-2 mt-4 text-[clamp(2.4rem,10vw,4.5rem)] leading-[1.05] font-medium tracking-[-0.03em] text-cream`}
                >
                  {casa.name}
                </h1>
                <p className="casa-hero-rise casa-hero-rise-3 mt-4 max-w-md text-base leading-6 text-cream/90">
                  {casa.street}. {casa.landmark}
                </p>
                <div className="casa-hero-rise casa-hero-rise-4 mt-6 flex flex-col gap-3 sm:flex-row">
                  <Button asChild variant="accent" size="md" className="h-12">
                    <Link href="/casa/carta">Ver la carta</Link>
                  </Button>
                  <Button asChild variant="onPhoto" size="md" className="h-12">
                    <Link href="/casa/reservas">Reservas</Link>
                  </Button>
                </div>
                <p className="mt-6 max-w-md rounded-2xl border border-cream/25 px-4 py-3 text-sm leading-5 text-cream/85">
                  Falta la fotografía de la fachada y del interior. No se usa la del restaurante.
                </p>
              </div>
            </div>
            <Link
              href="/casa#lugar"
              className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-8 hidden size-11 items-center justify-center text-cream outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream md:inline-flex"
              aria-label="Bajar a la siguiente sección"
            >
              <ChevronDownIcon className="size-6" aria-hidden />
            </Link>
          </section>

          <Section id="lugar" spacing="sm" className="scroll-mt-24 bg-cream">
            <Container>
              <Reveal>
                <Eyebrow className="text-terracotta">El lugar</Eyebrow>
                <Heading as="h2" size="h2" className="mt-4 max-w-[34rem]">
                  {casa.highlights.join(" · ")}
                </Heading>
                <Text className="mt-4 max-w-xl">
                  La carta digital, las zonas y las reservas en línea todavía no están configuradas. Esta vista solo muestra la ficha que el sitio ya publica.
                </Text>
              </Reveal>
            </Container>
          </Section>

          <Section id="ubicacion" spacing="sm" className="scroll-mt-24 bg-cream">
            <Container>
              <Reveal>
                <Eyebrow className="text-terracotta">Visítanos</Eyebrow>
                <Heading as="h2" size="h2" className="mt-4">
                  Ven a encontrarnos.
                </Heading>
              </Reveal>
              <div className="mt-6 max-w-3xl">
                <VisitLocationCard location={casa.venue} hours={[...casa.hours]} />
              </div>
            </Container>
          </Section>
        </main>
        <CasaFooter />
      </div>
    </div>
  )
}

export { CasaHome }
