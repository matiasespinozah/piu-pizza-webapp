import { cn } from "cn"

type SantaHatMarkProps = {
  className?: string
}

/** Gorro de la referencia: rojo #B3463B, borde oliva, borla dorada #B69A5E. */
function SantaHatMark({ className }: SantaHatMarkProps) {
  return (
    <svg
      viewBox="0 0 40 34"
      className={cn("block h-auto w-full", className)}
      aria-hidden
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M7.5 24.5h25c0-1.5-.3-3-.9-4.5-1.5-4.5-5.5-8.5-11.5-9.5-4-.7-8 .5-10.5 3.5-4 1.5-6.5 5.5-7 9.5-.2 1.2-.1 2.2 0 3.5 3.3.2 6.2.2 8.5.5 3.3.5 6.5.5 11.4.5Z"
        fill="var(--carta-nav-red)"
        stroke="var(--brand-olive)"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="M5.5 22.5c-1-3-.5-6.5 1.5-9 1.5 1.2 2.5 3 2.2 5.2-.2 1.5-.8 2.8-1.8 3.8Z"
        fill="var(--carta-nav-red)"
        stroke="var(--brand-olive)"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle
        cx="6.8"
        cy="9.2"
        r="3.1"
        fill="var(--carta-nav-gold)"
        stroke="var(--brand-olive)"
        strokeWidth="0.85"
      />
      <path
        d="M5 24.5h30v4.8H5z"
        fill="var(--brand-cream)"
        stroke="var(--brand-olive)"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path d="M5 28.2h30v0.85H5z" fill="var(--surface-raised)" />
    </svg>
  )
}

export { SantaHatMark }