import Link from "next/link"
import { cn } from "cn"

import { CopyrightYear } from "@/components/features/layout/copyright-year"
import { Logo } from "@/components/ui/logo"
import { Container } from "@/components/ui/layout"
import { textLinkVariants } from "@/components/ui/text-link"
import { FooterSocialLinks } from "@/components/features/layout/footer-social-links"
import { casaPublicProfile } from "@/lib/casa/public"
import { socialLinks } from "@/lib/site"

const links = [
  { href: "/casa#inicio", label: "Inicio" },
  { href: "/casa/carta", label: "Carta" },
  { href: "/casa/reservas", label: "Reservas" },
  { href: "/nosotros", label: "Nosotros" },
  { href: "/legal#condiciones", label: "Condiciones de reserva" },
  { href: "/legal#privacidad", label: "Política de privacidad" },
] as const

function CasaFooter() {
  const casa = casaPublicProfile()
  const casaInstagram = socialLinks.find((item) => item.id === "instagram-casa")
  const phone = casa.whatsappPhone
  const phoneLabel = phone ? `+${phone}` : "WhatsApp"

  return (
    <footer className="bg-olive text-cream">
      <Container className="grid gap-12 py-16 sm:py-20 lg:grid-cols-3 lg:gap-16 lg:py-24">
        <div>
          <Link
            href="/casa#inicio"
            className="inline-flex rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream md:hidden"
          >
            <Logo size={88} className="size-[5.5rem]" />
          </Link>
          <div className="hidden md:block">
            <p className="font-heading text-[2.75rem] leading-none font-black tracking-[-0.045em]">PIÙ</p>
            <p className="mt-3 font-label text-xs font-semibold tracking-[0.16em] text-terracotta-soft uppercase">Casa PIÙ</p>
            <p className="mt-6 max-w-[16rem] text-base leading-6 text-cream/85">{casa.street}</p>
          </div>
        </div>

        <nav aria-label="Pie de página" className="hidden flex-col md:flex">
          <p className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta-soft uppercase">Explorar</p>
          <ul className="mt-5">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className={cn(
                    textLinkVariants({ variant: "nav" }),
                    "px-0 text-cream decoration-terracotta-soft hover:text-terracotta-soft focus-visible:outline-cream",
                  )}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col gap-10">
          <div>
            <h2 className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta-soft uppercase">Horario de visita</h2>
            <dl className="mt-5 space-y-3 text-[0.9375rem] leading-5">
              {casa.hours.map((row) => (
                <div key={row.days} className="flex max-w-[22rem] justify-between gap-6">
                  <dt className="text-cream/80">{row.days}</dt>
                  <dd className="font-label font-semibold tabular-nums">{row.hours}</dd>
                </div>
              ))}
            </dl>
            {casa.hoursNote ? <p className="mt-4 max-w-[22rem] text-sm leading-5 text-cream/80">{casa.hoursNote}</p> : null}
          </div>

          <div>
            <p className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta-soft uppercase">Contacto</p>
            <ul className="mt-4 flex flex-col gap-3">
              <li>
                <a
                  href={casa.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-cream underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream"
                >
                  WhatsApp {phoneLabel}
                </a>
              </li>
              {casaInstagram ? (
                <li>
                  <FooterSocialLinks links={[casaInstagram]} />
                </li>
              ) : null}
              <li>
                <a
                  href={casa.mapsSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-cream underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream"
                >
                  {casa.street}, {casa.locality}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </Container>
      <div className="border-t border-[color-mix(in_srgb,var(--brand-cream),transparent_82%)]">
        <Container className="flex flex-col gap-2 py-6 text-sm text-cream/75 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <CopyrightYear /> {casa.name}
          </p>
          <p>Vista previa. Este local no está publicado.</p>
        </Container>
      </div>
    </footer>
  )
}

export { CasaFooter }
