import { CalendarDays, LayoutGrid } from "lucide-react"

import { Eyebrow, Heading, Text } from "@/components/ui/typography"

function CasaAdminHome() {
  const metrics = ["Reservas de hoy", "Solicitudes pendientes", "Mesas activas", "Productos publicados"]
  return (
    <div className="mx-auto flex w-full max-w-[76rem] min-w-0 flex-col gap-3.5 lg:gap-5">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="min-w-0 font-heading text-[1.7rem] leading-none font-extrabold tracking-tight text-olive">Inicio</h1>
          <p className="admin-date-pill inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2 text-[0.6875rem] font-semibold text-olive">
            <CalendarDays aria-hidden className="size-3.5 text-terracotta" />
            Casa PIÙ
          </p>
        </div>
        <p className="flex items-center gap-2 text-sm text-olive-muted">
          <LayoutGrid aria-hidden className="size-4 text-terracotta" />
          Todavía no hay datos de operación
        </p>
      </header>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((title) => (
          <li key={title} className="admin-sheet rounded-2xl p-3">
            <p className="text-sm font-semibold text-olive">{title}</p>
            <p className="mt-2 font-heading text-2xl font-extrabold text-olive">—</p>
            <p className="mt-1 text-xs text-olive-muted">Sin datos</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

function CasaAdminModule({ title, detail }: { title: string; detail: string }) {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      <Eyebrow>Sin datos</Eyebrow>
      <Heading as="h1" size="h3">
        {title}
      </Heading>
      <Text tone="muted">{detail}</Text>
    </section>
  )
}

export { CasaAdminHome, CasaAdminModule }
