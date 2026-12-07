import { criticalFingerprint, defaultOperationRules, operationsDocument } from "@/lib/reservations/operations"

/** Documento de operaciones compatible con el motor de Restaurant, solo cupo web general (salón). */
function buildCasaParityOperationsDocument(webCovers: number, maxParty = 20, serviceMinutes = 90) {
  const rules = defaultOperationRules()
  rules.serviceMinutes = serviceMinutes
  rules.tables = []
  rules.sectors = { salon: { total: 0, web: webCovers }, terrace: { total: 0, web: 0 } }
  rules.maxParty = { salon: maxParty, terrace: maxParty }
  rules.productionReady = true
  rules.validatedFingerprint = criticalFingerprint(rules)
  return operationsDocument(rules)
}

export { buildCasaParityOperationsDocument }