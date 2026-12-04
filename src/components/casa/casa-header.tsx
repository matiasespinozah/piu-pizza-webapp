"use client"

import * as React from "react"
import Link from "next/link"
import { MenuIcon } from "lucide-react"
import { cn } from "cn"

import { Button, buttonVariants } from "@/components/ui/button"
import { Logo } from "@/components/ui/logo"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { textLinkVariants } from "@/components/ui/text-link"

const links = [
  { href: "/casa#inicio", id: "inicio", label: "Inicio" },
  { href: "/casa/carta", id: "carta", label: "Carta" },
  { href: "/nosotros", id: "nosotros", label: "Nosotros" },
  { href: "/casa/reservas", id: "reservas", label: "Reservas" },
] as const

function CasaHeader({ page = "home" }: { page?: "home" | "carta" | "reservas" }) {
  const [scrolled, setScrolled] = React.useState(false)
  const solid = page !== "home"

  React.useEffect(() => {
    if (solid) return
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [solid])

  return (
    <header
      data-scrolled={scrolled ? "" : undefined}
      data-solid={solid ? "" : undefined}
      className="group fixed inset-x-0 top-0 z-40 bg-cream pt-safe text-olive shadow-none data-[solid]:border-b data-[solid]:border-transparent data-[solid]:bg-olive data-[solid]:text-cream data-[solid]:shadow-tactile md:bg-transparent md:text-cream md:shadow-none md:transition-[background-color,box-shadow,color] md:duration-300 md:data-[scrolled]:bg-olive md:data-[scrolled]:shadow-tactile md:data-[solid]:border-transparent md:data-[solid]:bg-olive md:data-[solid]:shadow-tactile motion-reduce:transition-none"
    >
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-5 sm:px-6 md:h-16 md:group-data-[scrolled]:h-14 lg:gap-6 lg:px-8">
        <Link
          href="/experiencias"
          className="inline-flex shrink-0 rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-olive group-data-[solid]:focus-visible:outline-cream md:focus-visible:outline-cream"
        >
          <Logo size={56} alt="" priority className="size-[3.25rem] md:size-11" />
          <span className="sr-only">Casa PIÙ, ir al inicio</span>
        </Link>

        <nav aria-label="Principal" className="ms-auto hidden items-center gap-1 md:flex lg:gap-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={page === "home" && link.id === "inicio" ? "page" : page === link.id ? "page" : undefined}
              className={cn(
                textLinkVariants({ variant: "nav" }),
                "px-2.5 text-cream decoration-terracotta underline-offset-[0.7rem] hover:text-cream focus-visible:outline-cream aria-[current=page]:underline",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <Button asChild variant="accent" size="md" className="ms-auto hidden md:ms-1 md:inline-flex">
          <Link href="/casa/reservas">Reservas</Link>
        </Button>

        <Sheet>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-olive hover:bg-olive-hover hover:text-olive focus-visible:outline-olive group-data-[solid]:text-cream group-data-[solid]:hover:bg-cream/15 group-data-[solid]:hover:text-cream group-data-[solid]:focus-visible:outline-cream md:hidden"
              aria-label="Abrir menú"
            >
              <MenuIcon />
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="pb-safe rounded-t-2xl">
            <SheetHeader>
              <SheetTitle>Casa PIÙ</SheetTitle>
              <SheetDescription>Pizza & Dolce</SheetDescription>
            </SheetHeader>
            <nav aria-label="Móvil" className="flex flex-col gap-1 px-3 pb-2">
              {links.map((link) => (
                <SheetClose asChild key={link.href}>
                  <Link
                    href={link.href}
                    className={cn(textLinkVariants({ variant: "nav" }), "w-full px-1 decoration-terracotta")}
                  >
                    {link.label}
                  </Link>
                </SheetClose>
              ))}
            </nav>
            <div className="px-4 pb-4">
              <SheetClose asChild>
                <Link href="/casa/reservas" className={cn(buttonVariants({ variant: "accent", size: "md" }), "w-full")}>
                  Reservas
                </Link>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  )
}

export { CasaHeader }
