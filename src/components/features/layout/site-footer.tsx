import Link from "next/link"
import { cn } from "cn"

import { CopyrightYear } from "@/components/features/layout/copyright-year"
import { FooterSocialLinks } from "@/components/features/layout/footer-social-links"
import { Button } from "@/components/ui/button"
import { Logo } from "@/components/ui/logo"
import { Container } from "@/components/ui/layout"
import { textLinkVariants } from "@/components/ui/text-link"
import { publicSocialLinks, publicVisitVenues } from "@/lib/public-venues"
import type { HoursLine } from "@/lib/reservations/schedule"
import { footerNav } from "@/lib/site"

type FooterVenue = {
  id: string
  name: string
  hours: HoursLine[]
}

function shortDays(label: string) {
  if (label === "Lunes a jueves") return "Lun – jue"
  if (label === "Viernes y sábado") return "Vie – sáb"
  if (label === "Domingo") return "Dom"
  return label
}

function SiteFooter({ venues }: { venues: FooterVenue[] }) {
  return (
    <footer className="bg-olive text-cream">
      <Container className="flex flex-col gap-8 py-8 md:py-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream"
            >
              <Logo size={56} className="size-14" />
            </Link>
            <div>
              <p className="font-heading text-3xl leading-none font-black tracking-[-0.045em]">PIÙ</p>
              <p className="mt-1 font-label text-[0.65rem] font-semibold tracking-[0.16em] text-terracotta-soft uppercase">Pizza & Dolce</p>
            </div>
          </div>
          <nav aria-label="Pie de página">
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {footerNav.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={cn(
                      textLinkVariants({ variant: "nav" }),
                      "min-h-11 px-0 text-sm text-cream decoration-terracotta-soft hover:text-terracotta-soft focus-visible:outline-cream",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {venues.map((venue) => (
            <div key={venue.id}>
              <h2 className="font-label text-[0.65rem] font-semibold tracking-[0.16em] text-terracotta-soft uppercase">{venue.name}</h2>
              <dl className="mt-2 grid max-w-[15rem] grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1 text-sm leading-5">
                {venue.hours.map((row) => (
                  <div key={row.days} className="contents">
                    <dt className="text-cream/75">{shortDays(row.days)}</dt>
                    <dd className="font-label font-semibold tabular-nums">{row.hours}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>

        <FooterSocialLinks links={publicSocialLinks()} />
      </Container>

      <div className="border-t border-[color-mix(in_srgb,var(--brand-cream),transparent_82%)]">
        <Container className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 pe-16 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pe-20">
          <p className="text-sm leading-5 text-cream/70">
            © <CopyrightYear /> PIÙ Pizza & Dolce. Todos los derechos reservados.
          </p>
          <Button asChild variant="onPhoto" size="sm">
            <Link href="/admin/login">Acceso empleados</Link>
          </Button>
        </Container>
      </div>
    </footer>
  )
}

function footerVenues(restaurantHours: HoursLine[]): FooterVenue[] {
  return publicVisitVenues().map((venue) => ({
    id: venue.id,
    name: venue.name,
    hours: venue.scheduleHours ? [...venue.scheduleHours] : restaurantHours,
  }))
}

export { SiteFooter, footerVenues }
export type { FooterVenue }