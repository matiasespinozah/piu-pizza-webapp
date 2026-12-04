"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import {
  BarChart3Icon,
  BookOpenIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ClipboardListIcon,
  HomeIcon,
  MenuIcon,
  SettingsIcon,
  UserRoundIcon,
  UtensilsCrossedIcon,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Logo } from "@/components/ui/logo"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import type { CasaAdminNavItem, CasaAdminSection } from "@/lib/casa/admin-nav"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import { cn } from "cn"

import "@/components/features/admin/admin-shell.css"

const sectionIcon: Record<CasaAdminSection, LucideIcon> = {
  inicio: HomeIcon,
  reservas: CalendarDaysIcon,
  atencion: ClipboardListIcon,
  mesas: UtensilsCrossedIcon,
  disponibilidad: CalendarRangeIcon,
  carta: BookOpenIcon,
  configuracion: SettingsIcon,
  personal: UserRoundIcon,
  metricas: BarChart3Icon,
}

type CasaAdminFrameProps = {
  email: string
  roleLabel: string
  sections: readonly CasaAdminNavItem[]
  restaurantAuthorized: boolean
  restaurantOpen: boolean
  children: ReactNode
}

function CasaAdminFrame({ email, roleLabel, sections, restaurantAuthorized, restaurantOpen, children }: CasaAdminFrameProps) {
  const pathname = usePathname()
  const barItems = sections.filter((item) => item.mobile)
  const moreItems = sections.filter((item) => !item.mobile)
  const who = email || "Cuenta del equipo"

  return (
    <div className="min-h-svh bg-background text-foreground">
      <div className="lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-svh flex-col bg-olive text-cream lg:flex">
          <Brand />
          <VenueSwitch tone="sidebar" restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
          <CasaNav items={sections} pathname={pathname} />
          <AccountMenu who={who} email={email} roleLabel={roleLabel} />
        </aside>

        <div className="min-w-0 bg-olive lg:bg-[#f3f1e6]">
          <header className="sticky top-0 z-40 flex h-[4.25rem] items-center gap-3 bg-olive px-4 text-cream lg:hidden">
            <Logo size={36} alt="PIÙ" className="rounded-full" />
            <p className="min-w-0 flex-1 truncate font-heading text-lg leading-none font-extrabold tracking-tight">
              Casa <span className="font-semibold text-cream/80">Admin</span>
            </p>
            {moreItems.length > 0 ? <MoreSheet items={moreItems} pathname={pathname} /> : null}
            <AccountSheet who={who} email={email} roleLabel={roleLabel} restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
          </header>
          <main className="admin-sheet min-w-0 rounded-t-[1.75rem] px-3.5 pt-4 pb-28 lg:rounded-none lg:px-8 lg:py-8 lg:pb-10">{children}</main>
          <BottomNav items={barItems} pathname={pathname} />
        </div>
      </div>
    </div>
  )
}

function isActive(pathname: string, href: string) {
  if (href === "/casa-admin") return pathname === "/casa-admin"
  return pathname === href || pathname.startsWith(`${href}/`)
}

function Brand() {
  return (
    <Link href="/casa-admin" className="flex items-center gap-3 px-4 py-5">
      <Logo size={40} alt="" />
      <span className="min-w-0">
        <span className="block font-heading text-lg leading-none font-extrabold tracking-tight">Casa PIÙ</span>
        <span className="mt-1 block text-xs text-cream/70">Administración</span>
      </span>
    </Link>
  )
}

function VenueSwitch({
  tone,
  restaurantAuthorized,
  restaurantOpen,
}: {
  tone: "sidebar" | "sheet"
  restaurantAuthorized: boolean
  restaurantOpen: boolean
}) {
  const onDark = tone === "sidebar"
  return (
    <div className={onDark ? "px-3 pb-3" : "px-0 pb-1"}>
      <p className={cn("px-3 pb-2 text-xs font-semibold tracking-wide uppercase", onDark ? "text-cream/60" : "text-olive-muted")}>Establecimiento</p>
      <p className={cn("flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold", onDark ? "bg-cream text-olive" : "bg-olive text-cream")}>Casa PIÙ</p>
      {restaurantAuthorized ? (
        restaurantOpen ? (
          <Link
            href="/admin"
            className={cn("mt-1 flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold", onDark ? "text-cream/85 hover:bg-cream/10" : "text-olive hover:bg-olive/5")}
          >
            Restaurant PIÙ
          </Link>
        ) : (
          <p className={cn("mt-1 px-3 text-xs leading-5", onDark ? "text-cream/70" : "text-olive-muted")}>
            Restaurant PIÙ está autorizado. Su sesión no se abre desde Casa.
          </p>
        )
      ) : null}
    </div>
  )
}

function CasaNav({ items, pathname }: { items: readonly CasaAdminNavItem[]; pathname: string }) {
  return (
    <nav aria-label="Secciones de Casa" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
      {items.map((item) => {
        const active = isActive(pathname, item.href)
        const Icon = sectionIcon[item.section]
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold",
              active ? "bg-cream text-olive" : "text-cream/85 hover:bg-cream/10",
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

function BottomNav({ items, pathname }: { items: readonly CasaAdminNavItem[]; pathname: string }) {
  if (items.length === 0) return null
  return (
    <nav
      aria-label="Secciones de Casa"
      className="admin-sheet fixed inset-x-0 bottom-0 z-40 border-t border-olive-line/70 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(43,52,31,0.06)] lg:hidden"
    >
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = isActive(pathname, item.href)
          const Icon = sectionIcon[item.section]
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[4.25rem] flex-col items-center justify-center gap-1 px-0.5 text-center text-[0.625rem] leading-tight font-semibold",
                  active ? "text-olive" : "text-olive-muted",
                )}
              >
                <span className={cn("flex h-8 min-w-12 items-center justify-center rounded-2xl px-2", active && "bg-olive text-cream")}>
                  <Icon aria-hidden className="size-5" />
                </span>
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function MoreSheet({ items, pathname }: { items: readonly CasaAdminNavItem[]; pathname: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" className="flex size-11 items-center justify-center rounded-full text-cream" aria-label="Más secciones">
          <MenuIcon aria-hidden className="size-5" />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="admin-sheet gap-0 rounded-t-[1.75rem] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-olive/15" />
        <SheetTitle className="font-heading text-base text-olive">Más secciones</SheetTitle>
        <SheetDescription className="sr-only">Configuración, personal y métricas autorizadas</SheetDescription>
        <nav className="mt-4 flex flex-col gap-1" aria-label="Más secciones de Casa">
          {items.map((item) => {
            const Icon = sectionIcon[item.section]
            const active = isActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-semibold text-olive"
                onClick={() => setOpen(false)}
              >
                <Icon aria-hidden className="size-4" />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </SheetContent>
    </Sheet>
  )
}

function accountIdentity(email: string) {
  const source = email || "PIÙ"
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  const initials = `${parts[0]?.[0] ?? "P"}${parts[1]?.[0] ?? ""}`.toLocaleUpperCase("es-CL")
  return initials
}

function AccountAvatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full bg-cream font-heading text-sm font-extrabold text-olive", className)}>
      {initials}
    </span>
  )
}

function AccountPanel({
  who,
  email,
  roleLabel,
  restaurantAuthorized = false,
  restaurantOpen = false,
}: {
  who: string
  email: string
  roleLabel: string
  restaurantAuthorized?: boolean
  restaurantOpen?: boolean
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <AccountAvatar initials={accountIdentity(who)} />
        <div className="min-w-0">
          {email ? <p className="truncate text-sm text-olive-muted">{email}</p> : null}
          <p className="text-xs font-semibold tracking-wide text-terracotta uppercase">{roleLabel}</p>
        </div>
      </div>
      <div className="lg:hidden">
        <VenueSwitch tone="sheet" restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
      </div>
      <LogoutButton />
      <Link href="/casa" className="inline-flex h-11 items-center justify-center text-sm font-semibold text-olive">
        Ver Casa PIÙ
      </Link>
    </div>
  )
}

function AccountMenu({ who, email, roleLabel }: { who: string; email: string; roleLabel: string }) {
  return (
    <div className="mt-auto border-t border-cream/15 p-3">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
            aria-label="Mi cuenta"
          >
            <AccountAvatar initials={accountIdentity(who)} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="admin-sheet min-w-72 rounded-2xl p-4">
          <AccountPanel who={who} email={email} roleLabel={roleLabel} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function AccountSheet({
  who,
  email,
  roleLabel,
  restaurantAuthorized,
  restaurantOpen,
}: {
  who: string
  email: string
  roleLabel: string
  restaurantAuthorized: boolean
  restaurantOpen: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
          aria-label="Mi cuenta"
        >
          <AccountAvatar initials={accountIdentity(who)} className="border border-cream/40" />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="admin-sheet gap-0 rounded-t-[1.75rem] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-olive/15" />
        <SheetTitle className="font-heading text-base text-olive">Mi cuenta</SheetTitle>
        <SheetDescription className="sr-only">Correo, acceso y cierre de sesión de Casa</SheetDescription>
        <div className="mt-4">
          <AccountPanel who={who} email={email} roleLabel={roleLabel} restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
        </div>
      </SheetContent>
    </Sheet>
  )
}

function LogoutButton() {
  const [pending, setPending] = useState(false)

  async function logout() {
    if (pending) return
    setPending(true)
    try {
      await fetch("/admin/casa/session", {
        method: "DELETE",
        headers: { [casaRequestHeader]: casaRequestValue },
      })
    } finally {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa para borrar la sesión
      window.location.assign("/casa-admin/login")
    }
  }

  return (
    <Button type="button" variant="secondary" className="w-full" loading={pending} onClick={logout}>
      Cerrar sesión de Casa
    </Button>
  )
}

export { CasaAdminFrame }
