/** Referencia visible Casa, por ejemplo CASA-2021. */
const casaPublicReferencePattern = /^CASA-\d{4}$/

function formatCasaPublicReference(value: number) {
  return `CASA-${String(value).padStart(4, "0")}`
}

function claimCasaPublicReference(taken: ReadonlySet<string>, draw: () => number, attempts = 8) {
  const seen = new Set(taken)
  for (let index = 0; index < attempts; index += 1) {
    const candidate = formatCasaPublicReference(draw())
    if (!seen.has(candidate)) return candidate
    seen.add(candidate)
  }
  return null
}

export { casaPublicReferencePattern, claimCasaPublicReference, formatCasaPublicReference }