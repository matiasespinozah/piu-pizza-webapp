const legalDocumentVersion = "2.0"
const legalDocumentLabel = "3 de diciembre de 2026"
const legalPagePath = "/legal"
const legalCondicionesHref = `${legalPagePath}#condiciones`
const legalPrivacidadHref = `${legalPagePath}#privacidad`

const legalFooterLinks = [
  { href: legalCondicionesHref, label: "Condiciones de reserva" },
  { href: legalPrivacidadHref, label: "Política de privacidad" },
] as const

export { legalCondicionesHref, legalDocumentLabel, legalDocumentVersion, legalFooterLinks, legalPagePath, legalPrivacidadHref }