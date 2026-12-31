import type { Metadata } from "next"

import { PublicHomePage } from "@/components/features/home/public-home-page"

import "./home.css"

export const metadata: Metadata = {
  title: { absolute: "Pizzería en Maipú · PIÙ Pizza & Dolce" },
  description:
    "Pizzas artesanales, ingredientes reales y un ambiente pensado para disfrutar sin apuro. Estamos en Primera Transversal 2595, Maipú. Reserva tu mesa.",
  alternates: { canonical: "/" },
  openGraph: {
    url: "/",
    images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630, alt: "El local de PIÙ Pizza & Dolce" }],
    title: "PIÙ — Pizza & Dolce",
    description: "Pizzas artesanales, ingredientes reales y un ambiente pensado para disfrutar sin apuro.",
    locale: "es_CL",
    type: "website",
  },
}

export default function Home() {
  return <PublicHomePage />
}
