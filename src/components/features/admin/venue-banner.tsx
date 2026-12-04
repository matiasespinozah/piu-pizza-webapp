function VenueBanner({ venue }: { venue: string }) {
  return (
    <p className="sticky top-0 z-50 flex h-8 items-center justify-center bg-[#c6ff3c] px-3 text-center text-sm font-semibold text-olive">
      Estás en {venue}
    </p>
  )
}

export { VenueBanner }
