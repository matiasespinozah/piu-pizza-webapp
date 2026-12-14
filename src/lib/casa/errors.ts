/** El acceso a datos de Casa PIÙ se negó. Nunca se redirige a Restaurant PIÙ. */
class CasaDataError extends Error {
  readonly code:
    | "invalid-id"
    | "escape"
    | "unknown-collection"
    | "wrong-branch"
    | "disabled"
    | "unconfigured"
    | "production-blocked"
    | "invalid-document"
    | "unavailable"
    | "conflict"

  readonly reason: string

  constructor(
    code:
      | "invalid-id"
      | "escape"
      | "unknown-collection"
      | "wrong-branch"
      | "disabled"
      | "unconfigured"
      | "production-blocked"
      | "invalid-document"
      | "unavailable"
      | "conflict",
    reason = "",
  ) {
    const message =
      code === "conflict" && reason === "retry-exhausted"
        ? "Hay mucha demanda en este momento. Espera unos segundos y vuelve a intentar. Si ya enviaste la solicitud, usa el enlace de seguimiento."
        : reason.trim()
          ? reason
        : {
            "invalid-id": "El identificador de Casa PIÙ no es válido.",
            escape: "Esa referencia intenta salir del árbol de Casa PIÙ.",
            "unknown-collection": "Esa colección no pertenece a Casa PIÙ.",
            "wrong-branch": "Esta capa solo acepta el establecimiento casa-piu.",
            disabled: "Casa PIÙ está deshabilitada.",
            unconfigured: "Casa PIÙ no tiene esa configuración. No se consulta Restaurant PIÙ.",
            "production-blocked": "Casa PIÙ solo puede usar el emulador local en este hito.",
            "invalid-document": "El documento de Casa PIÙ no cumple el contrato.",
            unavailable: "No hay disponibilidad para esa solicitud de Casa PIÙ.",
            conflict: "Esa operación de Casa PIÙ entra en conflicto con otra reserva.",
          }[code]
    super(message)
    this.name = "CasaDataError"
    this.code = code
    this.reason = reason
  }
}

export { CasaDataError }
