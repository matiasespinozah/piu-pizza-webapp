import { permanentRedirect } from "next/navigation"

/** La entrada del dominio abre el selector de locales. */
export default function Home() {
  permanentRedirect("/experiencias")
}