import { legalDocumentLabel, legalDocumentVersion } from "@/lib/legal/meta"
import { parseLegalMarkdown } from "@/lib/legal/render-markdown"
import { Heading, Text } from "@/components/ui/typography"
import { Container, Section } from "@/components/ui/layout"
import { Separator } from "@/components/ui/separator"

function slugForHeading(text: string) {
  if (text.includes("PARTE I")) return "condiciones"
  if (text.includes("PARTE II")) return "privacidad"
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
  if (normalized.includes("condiciones generales de reserva")) return "condiciones"
  if (normalized.includes("politica de privacidad")) return "privacidad"
  return normalized.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || undefined
}

function LegalDocumentBody({ source }: { source: string }) {
  const blocks = parseLegalMarkdown(source)
  return (
    <Section spacing="default" className="bg-cream pb-20">
      <Container className="max-w-3xl">
        <p className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta uppercase">PIÙ Pizza &amp; Dolce</p>
        <Heading as="h1" size="h2" className="mt-3">
          Condiciones de reserva y política de privacidad
        </Heading>
        <Text tone="muted" className="mt-2">
          Versión {legalDocumentVersion} · {legalDocumentLabel} · https://piupizzas.cl
        </Text>
        <Separator className="my-8" />
        <article className="legal-document space-y-4 text-olive-strong">
          {blocks.map((block, index) => {
            if (block.type === "hr") return <Separator key={`hr-${index}`} className="my-6" />
            if (block.type === "h1") {
              const id = slugForHeading(block.text)
              return (
                <Heading key={`h1-${index}`} as="h2" size="h3" {...(id ? { id } : {})} className="scroll-mt-24 pt-4 first:pt-0">
                  {block.text}
                </Heading>
              )
            }
            if (block.type === "h2") {
              const id = slugForHeading(block.text)
              return (
                <Heading key={`h2-${index}`} as="h3" size="h4" {...(id ? { id } : {})} className="scroll-mt-24 pt-3">
                  {block.text}
                </Heading>
              )
            }
            if (block.type === "h3") {
              return (
                <p key={`h3-${index}`} className="font-heading text-lg font-extrabold text-olive">
                  {block.text}
                </p>
              )
            }
            if (block.type === "ul") {
              return (
                <ul key={`ul-${index}`} className="list-disc space-y-2 pl-5 text-base leading-relaxed">
                  {block.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )
            }
            return (
              <p key={`p-${index}`} className="text-base leading-relaxed">
                {block.text}
              </p>
            )
          })}
        </article>
      </Container>
    </Section>
  )
}

export { LegalDocumentBody }