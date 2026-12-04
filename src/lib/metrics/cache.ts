/** Panel de visitas: evita releer hasta 31 documentos en cada clic del propietario. */
const metricsCacheLife = {
  stale: 60,
  revalidate: 120,
  expire: 600,
} as const

export { metricsCacheLife }