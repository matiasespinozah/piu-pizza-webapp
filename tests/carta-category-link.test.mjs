import test from "node:test"
import assert from "node:assert/strict"

import { cartaCategoryHref } from "@/lib/catalog/carta-category-link"

test("los enlaces de inicio usan el slug de la categoría en la carta", () => {
  const categories = [
    { id: "cafeteria", slug: "cafeteria", name: "Cafetería", sortOrder: 1, isVisible: true },
    { id: "sugerencias-del-chef", slug: "sugerencias-del-chef", name: "Chef", sortOrder: 0, isVisible: true },
  ]
  assert.equal(cartaCategoryHref("/carta", categories, "sugerencias-del-chef"), "/carta#sugerencias-del-chef")
  assert.equal(cartaCategoryHref("/casa/carta", categories, "cafeteria"), "/casa/carta#cafeteria")
})