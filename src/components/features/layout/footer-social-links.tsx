import Image from "next/image"
import { cn } from "cn"

import type { socialLinks } from "@/lib/site"

type FooterSocialLink = (typeof socialLinks)[number]

function FooterSocialLinks({ links, className }: { links: readonly FooterSocialLink[]; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-1 gap-2", links.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2", className)}>
      {links.map((link) => (
        <li key={link.id}>
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${link.label}, se abre en una pestaña nueva`}
            className="flex min-h-11 items-center gap-3 rounded-xl border border-cream/12 bg-cream/[0.06] px-3 py-2.5 outline-none transition-colors hover:border-cream/25 hover:bg-cream/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
          >
            <Image
              src={link.icon}
              alt=""
              width={32}
              height={32}
              className="size-8 shrink-0 overflow-hidden rounded-[22%] object-cover"
            />
            <span className="min-w-0 text-left">
              <span className="block font-label text-[0.6875rem] font-semibold tracking-[0.14em] text-terracotta-soft uppercase">
                {link.place} · {link.name}
              </span>
              <span className="block truncate font-label text-sm font-semibold leading-5 text-cream tabular-nums">{link.handle}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

export { FooterSocialLinks }