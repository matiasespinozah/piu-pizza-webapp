import type { CSSProperties } from "react"

import { cn } from "cn"

type NavidadStarMarkProps = {
  className?: string
  style?: CSSProperties
  pulse?: boolean
  tone?: "gold" | "cream"
}

/** Estrella de cuatro puntas de la referencia (dorado #B69A5E). */
function NavidadStarMark({ className, style, pulse = false, tone = "gold" }: NavidadStarMarkProps) {
  const fill = tone === "cream" ? "var(--brand-cream)" : "var(--carta-nav-gold)"

  return (
    <svg
      viewBox="0 0 16 16"
      style={style}
      className={cn(pulse && "carta-navidad-star motion-reduce:animate-none", className)}
      aria-hidden
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M8 1.2 9.55 6.45 14.8 8 9.55 9.55 8 14.8 6.45 9.55 1.2 8 6.45 6.45 8 1.2Z"
        fill={fill}
        stroke={tone === "cream" ? "var(--brand-cream)" : "color-mix(in srgb, var(--carta-nav-gold) 70%, var(--brand-olive))"}
        strokeWidth="0.35"
      />
    </svg>
  )
}

export { NavidadStarMark }