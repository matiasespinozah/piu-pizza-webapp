/** Identificadores estables de local. El texto visible puede cambiar; el id no. */
const venueIds = ["restaurant", "casa"] as const

type VenueId = (typeof venueIds)[number]

const experiences = [
  {
    id: "restaurant" as const,
    name: "PIÙ Pizzas Restaurant",
    kicker: "Restaurante",
    summary: "Pizzas artesanales, horno y mesa para encontrarse.",
    href: "/restaurante",
    action: "Conocer PIÙ Pizzas",
    address: "Primera Transversal 2595, Maipú",
  },
  {
    id: "casa" as const,
    name: "Casa PIÙ",
    kicker: "Pizzas y Cafetería",
    summary: "Pizzas y cafetería en Santa Rosa, con un espacio propio.",
    href: "/experiencias",
    action: "Pronto más novedades",
    address: "Av. Sta. Rosa 63, Maipú",
  },
] as const

export { experiences, venueIds }
export type { VenueId }