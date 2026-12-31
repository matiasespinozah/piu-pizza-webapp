import type { MetadataRoute } from "next"

import { casaPublicSiteEnabled } from "@/lib/casa/preview"
import { siteUrl } from "@/lib/site"

/** El panel, las APIs y el seguimiento de reservas no se indexan. Casa tampoco, mientras su sitio público esté apagado. */
export default function robots(): MetadataRoute.Robots {
  const disallow = ["/admin", "/api/", "/reservas/estado"]
  if (!casaPublicSiteEnabled()) disallow.push("/casa")
  return {
    rules: [{ userAgent: "*", allow: "/", disallow }],
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
