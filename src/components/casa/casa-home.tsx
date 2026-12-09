import { CasaChefSuggestions } from "@/components/casa/casa-chef-suggestions"
import { CasaEssenceSection } from "@/components/casa/casa-essence-section"
import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CasaHero } from "@/components/casa/casa-hero"
import { CasaReserveSection } from "@/components/casa/casa-reserve-section"
import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { VisitSection } from "@/components/features/home/visit-section"
import { casaCafeteriaProducts } from "@/lib/casa/catalog/suggestions"
import { readCasaMenu } from "@/server/casa/catalog/read"
import { connection } from "next/server"

async function CasaHome() {
  await connection()
  const menu = await readCasaMenu()
  const cafeteriaProducts = casaCafeteriaProducts(menu.products)

  return (
    <div className="bg-cream">
      <CasaHeader page="home" />
      <div className="overflow-x-clip">
        <main>
          <CasaVisitMeter surface="casa-home" />
          <CasaHero />
          <CasaChefSuggestions suggestions={cafeteriaProducts} categories={menu.categories} />
          <CasaEssenceSection />
          <CasaReserveSection />
          <VisitSection />
        </main>
        <CasaFooter />
      </div>
    </div>
  )
}

export { CasaHome }