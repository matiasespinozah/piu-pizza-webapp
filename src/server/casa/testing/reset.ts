import "server-only"

import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

/** Borra solo el árbol de prueba de Casa, dentro del emulador demo. No toca colecciones raíz. */
async function resetCasaBranch() {
  assertCasaDataTarget()
  const root = getDb().collection("branches").doc("casa-piu")
  await getDb().recursiveDelete(root)
}

export { resetCasaBranch }
