import "server-only"

import { clearStaffSession } from "@/server/auth/session"
import { clearCasaSession } from "@/server/casa/authorization/session"

/**
 * Cierra Restaurant y Casa en este navegador. Casa revoca el ticket de esa cookie;
 * no revoca refresh tokens globales para no cerrar otras sesiones del mismo usuario.
 */
async function clearTeamSessions() {
  try {
    await clearCasaSession()
  } catch {
    // Casa puede estar apagada en este entorno.
  }
  await clearStaffSession()
}

export { clearTeamSessions }