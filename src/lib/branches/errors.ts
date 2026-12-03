/** Un identificador de establecimiento no se puede resolver. Nunca se sustituye por Restaurant PIÙ. */
class BranchIdError extends Error {
  readonly code: "empty" | "unknown" | "legacy"

  constructor(code: "empty" | "unknown" | "legacy") {
    super(
      code === "empty"
        ? "Falta el identificador del establecimiento."
        : code === "legacy"
          ? "No hay una sola ruta histórica de Restaurant PIÙ."
          : "Ese establecimiento no existe.",
    )
    this.name = "BranchIdError"
    this.code = code
  }
}

export { BranchIdError }
