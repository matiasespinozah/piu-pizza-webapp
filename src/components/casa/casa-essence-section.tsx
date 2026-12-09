import { CasaPlaceHighlight } from "@/components/casa/casa-place-highlight"
import { Reveal } from "@/components/features/home/reveal"
import { Container, Section } from "@/components/ui/layout"
import { Eyebrow, Heading } from "@/components/ui/typography"

function CasaEssenceSection() {
  return (
    <Section id="esencia" spacing="sm" className="scroll-mt-24 bg-cream">
      <Container>
        <Reveal>
          <Eyebrow className="text-terracotta">Terraza</Eyebrow>
          <Heading as="h2" size="h2" className="mt-4 max-w-[34rem]">
            Una terraza para compartir.
          </Heading>
        </Reveal>
        <CasaPlaceHighlight />
      </Container>
    </Section>
  )
}

export { CasaEssenceSection }