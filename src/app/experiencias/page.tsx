import type { Metadata } from "next"

import { ExperienceGate } from "@/components/features/experiences/experience-gate"

export const metadata: Metadata = {
  title: { absolute: "Elige tu experiencia · PIÙ Pizza & Dolce" },
  description: "Dos espacios PIÙ en Maipú: Restaurant Più Pizzas y Casa PIÙ con Pizzas y Cafetería.",
  alternates: { canonical: "/experiencias" },
  openGraph: {
    url: "/experiencias",
    title: "Elige tu experiencia · PIÙ",
    description: "Restaurant Più Pizzas o Casa PIÙ: elige cómo quieres vivir PIÙ.",
    locale: "es_CL",
    type: "website",
  },
}

export default function ExperienciasPage() {
  return <ExperienceGate />
}