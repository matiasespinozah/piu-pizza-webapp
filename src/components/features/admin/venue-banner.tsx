import Link from "next/link"

function VenueBanner({ venue, showChangeLocal = false }: { venue: string; showChangeLocal?: boolean }) {
  return (
    <div className="sticky top-0 z-50 flex h-8 items-center justify-center gap-2 bg-[#c6ff3c] px-3 text-olive">
      <p className="truncate text-center text-sm font-semibold">Estás en {venue}</p>
      {showChangeLocal ? (
        <Link
          href="/admin/establecimientos"
          className="inline-flex h-6 shrink-0 items-center rounded-full bg-olive px-2.5 text-[0.6875rem] leading-none font-semibold text-cream outline-none focus-visible:ring-2 focus-visible:ring-olive focus-visible:ring-offset-2 focus-visible:ring-offset-[#c6ff3c]"
        >
          Cambiar de local
        </Link>
      ) : null}
    </div>
  )
}

export { VenueBanner }
