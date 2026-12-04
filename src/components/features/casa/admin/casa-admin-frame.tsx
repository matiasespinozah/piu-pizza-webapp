"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import {
  BookOpenIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ClipboardListIcon,
  HomeIcon,
  SettingsIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"

import { NotificationBell } from "@/components/features/admin/reservations/notification-bell"
import { VenueBanner } from "@/components/features/admin/venue-banner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Logo } from "@/components/ui/logo"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import type { CasaAdminNavItem, CasaAdminSection } from "@/lib/casa/admin-nav"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import { cn } from "cn"

import "@/components/features/admin/admin-shell.css"

const casaNoticeHeaders = { [casaRequestHeader]: casaRequestValue }

const sectionIcon: Record<CasaAdminSection, LucideIcon> = {
  inicio: HomeIcon,
  reservas: CalendarDaysIcon,
  atencion: ClipboardListIcon,
  mesas: HomeIcon,
  disponibilidad: CalendarRangeIcon,
  carta: BookOpenIcon,
  configuracion: SettingsIcon,
  personal: UserRoundIcon,
  metricas: HomeIcon,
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
  const sideItems = sections.filter((item) => item.section !== "atencion" && item.section !== "mesas" && item.section !== "metricas")
  const barItems = sideItems.filter((item) => item.section !== "personal" && item.section !== "disponibilidad")
  const who = email || "Cuenta del equipo"

  return (
    <div className="min-h-svh bg-background text-foreground">
      <VenueBanner venue="Casa PIÙ" />
      <div className="lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside className="sticky top-8 hidden h-[calc(100svh-2rem)] flex-col bg-olive text-cream lg:flex">
          <Brand />
          <VenueSwitch tone="sidebar" restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
          <CasaNav items={sideItems} pathname={pathname} />
          <AccountMenu who={who} email={email} roleLabel={roleLabel} restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
        </aside>

        <div className="min-w-0 bg-olive lg:bg-[#f3f1e6]">
          <header className="sticky top-8 z-40 flex h-[4.25rem] items-center gap-3 bg-olive px-4 text-cream lg:hidden">
            <Logo size={36} alt="PIÙ" className="rounded-full" />
            <p className="min-w-0 flex-1 truncate font-heading text-lg leading-none font-extrabold tracking-tight">
              PIÙ <span className="font-semibold text-cream/80">Admin</span>
            </p>
            <CasaBell />
            <AccountSheet who={who} email={email} roleLabel={roleLabel} restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
          </header>
          <div className="sticky top-8 z-30 hidden items-center justify-end gap-3 px-8 py-3 lg:flex">
            <CasaBell />
          </div>
          <main className="admin-sheet min-w-0 rounded-t-[1.75rem] px-3.5 pt-4 pb-28 lg:rounded-none lg:px-8 lg:py-8 lg:pb-10 lg:pt-0">{children}</main>
          <BottomNav items={barItems} pathname={pathname} />
        </div>
      </div>
    </div>
  )
}

function CasaServiceFrame({ email, roleLabel, children }: { email: string; roleLabel: string; children: ReactNode }) {
  const pathname = usePathname()
  const attention = pathname.startsWith("/casa-admin/atencion")
  const who = email || "Cuenta del equipo"
  return (
    <div className="min-h-svh bg-olive text-foreground">
      <VenueBanner venue="Casa PIÙ" />
      <header className="sticky top-8 z-40 flex h-[4.25rem] items-center gap-3 bg-olive px-4 text-cream">
        <Logo size={36} alt="PIÙ" className="rounded-full" />
        <p className="min-w-0 flex-1 truncate font-heading text-lg leading-none font-extrabold tracking-tight">
          PIÙ <span className="font-semibold text-cream/80">Atención</span>
        </p>
        <CasaBell />
        <AccountSheet who={who} email={email} roleLabel={roleLabel} restaurantAuthorized={false} restaurantOpen={false} />
      </header>
      <main className="admin-sheet min-w-0 rounded-t-[1.75rem] px-3.5 pt-4 pb-28">{children}</main>
      <nav
        aria-label="Atención"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-olive-line bg-cream px-2 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        <Link
          href="/casa-admin/atencion"
          aria-current={attention ? "page" : undefined}
          className={cn(
            "mx-auto flex h-14 max-w-sm flex-col items-center justify-center gap-0.5 text-xs font-semibold",
            attention ? "text-olive" : "text-olive-muted",
          )}
        >
          <ClipboardListIcon aria-hidden className="size-5" />
          Atención
        </Link>
      </nav>
    </div>
  )
}

function CasaBell() {
  return (
    <NotificationBell
      endpoint="/admin/casa/notices"
      requestHeaders={casaNoticeHeaders}
      markEnabled={false}
      reservationPath={(id) => `/casa-admin/reservas?id=${id}`}
    />
  )
}

function isActive(pathname: string, href: string) {
  if (href === "/casa-admin") return pathname === "/casa-admin"
  if (href === "/casa-admin/reservas" || href.endsWith("/disponibilidad")) return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

function Brand() {
  return (
    <Link href="/casa-admin" className="flex items-center gap-3 px-4 py-5">
      <Logo size={40} alt="" />
      <span className="min-w-0">
        <span className="block font-heading text-lg leading-none font-extrabold tracking-tight">PIÙ</span>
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
      {restaurantAuthorized && restaurantOpen ? (
        <Link
          href="/admin"
          className={cn("mt-1 flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold", onDark ? "text-cream/85 hover:bg-cream/10" : "text-olive hover:bg-olive/5")}
        >
          Restaurant PIÙ
        </Link>
      ) : null}
      {restaurantAuthorized && !restaurantOpen ? (
        <p className={cn("mt-1 px-3 text-xs leading-5", onDark ? "text-cream/70" : "text-olive-muted")}>
          Restaurant PIÙ está autorizado. Su sesión no se abre desde Casa.
        </p>
      ) : null}
    </div>
  )
}

function CasaNav({ items, pathname }: { items: readonly CasaAdminNavItem[]; pathname: string }) {
  return (
    <nav aria-label="Secciones del panel" className="flex flex-1 flex-col gap-1 px-3">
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
      aria-label="Secciones del panel"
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

function accountIdentity(who: string, email: string) {
  const name = who && who !== email ? who : ""
  const source = name || email || "PIÙ"
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  const initials = `${parts[0]?.[0] ?? "P"}${parts[1]?.[0] ?? ""}`.toLocaleUpperCase("es-CL")
  return { name, email, initials }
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
  restaurantAuthorized,
  restaurantOpen,
}: {
  who: string
  email: string
  roleLabel: string
  restaurantAuthorized: boolean
  restaurantOpen: boolean
}) {
  const identity = accountIdentity(who, email)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <AccountAvatar initials={identity.initials} />
        <div className="min-w-0">
          {identity.name ? <p className="truncate font-heading text-base font-bold text-olive">{identity.name}</p> : null}
          {identity.email ? <p className="truncate text-sm text-olive-muted">{identity.email}</p> : null}
          <p className="text-xs font-semibold tracking-wide text-terracotta uppercase">{roleLabel}</p>
        </div>
      </div>
      <VenueSwitch tone="sheet" restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
      <LogoutButton />
      <Link href="/" className="inline-flex h-11 items-center justify-center text-sm font-semibold text-olive">
        Ver el sitio
      </Link>
    </div>
  )
}

function AccountMenu({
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
  const identity = accountIdentity(who, email)
  return (
    <div className="mt-auto border-t border-cream/15 p-3">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
            aria-label="Mi cuenta"
          >
            <AccountAvatar initials={identity.initials} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="admin-sheet min-w-72 rounded-2xl p-4">
          <AccountPanel who={who} email={email} roleLabel={roleLabel} restaurantAuthorized={restaurantAuthorized} restaurantOpen={restaurantOpen} />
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
  const identity = accountIdentity(who, email)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
          aria-label="Mi cuenta"
        >
          <AccountAvatar initials={identity.initials} className="border border-cream/40" />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="admin-sheet gap-0 rounded-t-[1.75rem] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-olive/15" />
        <SheetTitle className="font-heading text-base text-olive">Mi cuenta</SheetTitle>
        <SheetDescription className="sr-only">Nombre, correo, rol y cierre de sesión</SheetDescription>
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
      Cerrar sesión
    </Button>
  )
}

export { CasaAdminFrame, CasaServiceFrame }
