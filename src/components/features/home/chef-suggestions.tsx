import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"

import { HomeSuggestionCard } from "@/components/features/home/home-suggestion-card"
import { Reveal } from "@/components/features/home/reveal"
import { Button } from "@/components/ui/button"
import { Container, Section } from "@/components/ui/layout"
import { Eyebrow, Heading, Text } from "@/components/ui/typography"
import { cartaCategoryHref } from "@/lib/catalog/carta-category-link"
import type { Category, Product } from "@/lib/catalog/types"

function ChefSuggestions({
  suggestions,
  categories,
}: {
  suggestions: readonly Product[]
  categories: readonly Category[]
}) {
  return (
    <Section
      id="sugerencias"
      aria-labelledby="sugerencias-heading"
      spacing="none"
      className="scroll-mt-24 bg-cream pt-10 pb-14 sm:pt-14 sm:pb-20 lg:py-24"
    >
      <Container>
        <Reveal className="flex max-w-[38rem] flex-col gap-5">
          <Eyebrow className="text-terracotta">Selección PIÙ</Eyebrow>
          <Heading id="sugerencias-heading" as="h2" size="h2">
            Sugerencias del chef
          </Heading>
          <Text>Tres pizzas para partir por lo mejor de la casa.</Text>
        </Reveal>
      </Container>

      <Reveal>
        <ul className="home-rail mx-auto mt-10 flex max-w-[1200px] snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-4 sm:scroll-px-6 sm:px-6 md:mt-12 lg:mt-14 lg:grid lg:grid-cols-3 lg:gap-8 lg:overflow-visible lg:px-8 lg:pb-0">
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.id}
              className="w-[min(19.5rem,78vw)] shrink-0 snap-start lg:w-auto lg:min-w-0"
            >
              <HomeSuggestionCard
                suggestion={suggestion}
                index={index}
                href={cartaCategoryHref("/carta", categories, suggestion.categoryId)}
              />
            </li>
          ))}
        </ul>
      </Reveal>

      <Container>
        <Reveal className="mt-10 lg:mt-12">
          <Button asChild variant="primary" size="lg" className="w-full sm:w-auto">
            <Link href="/carta">
              Ver carta
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        </Reveal>
      </Container>
    </Section>
  )
}

export { ChefSuggestions }
