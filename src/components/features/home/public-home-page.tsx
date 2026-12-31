import { ChefSuggestions } from "@/components/features/home/chef-suggestions"
import { EssenceSection } from "@/components/features/home/essence-section"
import { Hero } from "@/components/features/home/hero"
import { ReserveSection } from "@/components/features/home/reserve-section"
import { VisitSection } from "@/components/features/home/visit-section"
import { PublicFloatingWhatsApp } from "@/components/features/layout/public-floating-whatsapp"
import { PublicSiteFooter } from "@/components/features/layout/public-site-footer"
import { VisitMeter } from "@/components/features/metrics/visit-meter"
import { RestaurantJsonLd } from "@/components/features/seo/restaurant-json-ld"
import { SiteHeader } from "@/components/features/site-header"
import { getChefSuggestions, getPublicCatalog } from "@/server/dal/catalog"
import { getPublicWeek } from "@/server/reservations/public-hours"

async function PublicHomePage() {
  const [suggestions, catalog, week] = await Promise.all([getChefSuggestions(), getPublicCatalog(), getPublicWeek()])

  return (
    <div className="bg-cream">
      <RestaurantJsonLd week={week} />
      <SiteHeader />
      <PublicFloatingWhatsApp />
      <div className="overflow-x-clip">
        <main>
          <VisitMeter surface="home" />
          <Hero />
          <ChefSuggestions suggestions={suggestions} categories={catalog.categories} />
          <EssenceSection />
          <ReserveSection />
          <VisitSection />
        </main>
        <PublicSiteFooter />
      </div>
    </div>
  )
}

export { PublicHomePage }