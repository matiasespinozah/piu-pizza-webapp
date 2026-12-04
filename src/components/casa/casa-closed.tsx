import { Container, Section } from "@/components/ui/layout"
import { Heading, Text } from "@/components/ui/typography"
import { PublicSiteFooter } from "@/components/features/layout/public-site-footer"
import { CasaHeader } from "@/components/casa/casa-header"

function CasaClosed({
  page,
  title,
  body,
}: {
  page: "carta" | "reservas"
  title: string
  body: string
}) {
  return (
    <div className="bg-cream">
      <CasaHeader page={page} />
      <main className="pt-[calc(env(safe-area-inset-top)+4rem)]">
        <Section spacing="sm">
          <Container>
            <p className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta uppercase">Vista previa · no publicado</p>
            <Heading as="h1" size="h2" className="mt-4 max-w-xl">
              {title}
            </Heading>
            <Text className="mt-4 max-w-xl">{body}</Text>
          </Container>
        </Section>
      </main>
      <PublicSiteFooter />
    </div>
  )
}

export { CasaClosed }
