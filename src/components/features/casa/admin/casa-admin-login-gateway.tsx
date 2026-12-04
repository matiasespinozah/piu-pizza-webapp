"use client"

import { useEffect } from "react"

/** El hash no llega al servidor: un enlace viejo (`#token`) pasa a `?invite=` y el formulario lo pinta en el servidor. */
function CasaAdminLoginGateway() {
  useEffect(() => {
    const secret = window.location.hash.replace(/^#/, "").trim()
    if (secret) {
      window.location.replace(`/casa-admin/login?invite=${encodeURIComponent(secret)}`)
      return
    }
    window.location.replace("/admin/login")
  }, [])

  return null
}

export { CasaAdminLoginGateway }