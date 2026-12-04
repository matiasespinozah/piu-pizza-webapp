import { socialLinks, visitVenues, whatsappVenues } from "@/lib/site"

/**
 * Solo lo que el sitio ya publica de Casa Più.
 * Si falta la ficha, se detiene: no se rellenan huecos con Restaurant.
 */
function casaPublicProfile() {
  const venue = visitVenues.find((item) => item.id === "casa")
  const whatsapp = whatsappVenues.find((item) => item.id === "casa")
  const instagram = socialLinks.find((item) => item.id === "instagram-casa")
  if (!venue || venue.scheduleHours === null || !whatsapp || !instagram) {
    throw new Error("Falta la ficha pública de Casa PIÙ.")
  }
  const phone = whatsapp.href.match(/wa\.me\/(\d+)/)?.[1] ?? null
  return {
    name: venue.name,
    street: venue.street,
    locality: venue.locality,
    landmark: venue.landmark,
    highlights: venue.highlights,
    hours: venue.scheduleHours,
    hoursNote: venue.hoursNote,
    mapsSearchUrl: venue.mapsSearchUrl,
    mapsEmbedUrl: venue.mapsEmbedUrl,
    directionsUrl: venue.directionsUrl,
    whatsappHref: whatsapp.href,
    whatsappPhone: phone,
    instagramHref: instagram.href,
    instagramLabel: instagram.label,
    venue,
  }
}

export { casaPublicProfile }
