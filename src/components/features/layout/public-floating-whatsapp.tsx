import { FloatingWhatsApp } from "@/components/features/layout/floating-whatsapp"
import { publicWhatsappVenues } from "@/lib/public-venues"

function PublicFloatingWhatsApp() {
  return <FloatingWhatsApp venues={publicWhatsappVenues()} />
}

export { PublicFloatingWhatsApp }
