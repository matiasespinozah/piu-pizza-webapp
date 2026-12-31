import { casaPublicSiteEnabled } from "@/lib/casa/preview"
import { socialLinks, visitVenues, whatsappVenues } from "@/lib/site"

/** Locales, WhatsApp y redes que el sitio público puede mostrar. Casa queda fuera si su bandera pública está apagada. */
function publicVisitVenues() {
  return casaPublicSiteEnabled() ? visitVenues : visitVenues.filter((venue) => venue.id === "restaurant")
}

function publicWhatsappVenues() {
  return casaPublicSiteEnabled() ? whatsappVenues : whatsappVenues.filter((venue) => venue.id === "restaurant")
}

function publicSocialLinks() {
  return casaPublicSiteEnabled() ? socialLinks : socialLinks.filter((link) => link.id !== "instagram-casa")
}

export { publicSocialLinks, publicVisitVenues, publicWhatsappVenues }
