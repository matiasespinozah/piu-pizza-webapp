import type { MetadataRoute } from "next"

import { casaPublicSiteEnabled } from "@/lib/casa/preview"
import { siteUrl } from "@/lib/site"

/** Solo las páginas públicas. Sin fechas: no hay una fecha real de cambio por página. */
export default function sitemap(): MetadataRoute.Sitemap {
  const casa = casaPublicSiteEnabled()
    ? [
        { url: `${siteUrl}/casa`, changeFrequency: "weekly" as const, priority: 0.9 },
        { url: `${siteUrl}/casa/carta`, changeFrequency: "weekly" as const, priority: 0.88 },
        { url: `${siteUrl}/casa/reservas`, changeFrequency: "monthly" as const, priority: 0.82 },
      ]
    : []

  return [
    { url: `${siteUrl}/`, changeFrequency: "weekly", priority: 1 },
    ...casa,
    { url: `${siteUrl}/carta`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/reservas`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/nosotros`, changeFrequency: "monthly", priority: 0.5 },
  ]
}
