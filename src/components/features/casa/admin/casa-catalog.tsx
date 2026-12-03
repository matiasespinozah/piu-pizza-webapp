"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Heading, Text } from "@/components/ui/typography"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

type Category = { id: string; name: string; description: string; sortOrder: number; active: boolean; isVisible: boolean }
type Product = {
  id: string
  categoryId: string
  name: string
  description: string
  priceClp: number
  availability: "available" | "unavailable"
  isFeatured: boolean
  isVisible: boolean
  active: boolean
  sortOrder: number
}

const headers = { "content-type": "application/json", [casaRequestHeader]: casaRequestValue }

async function load() {
  const response = await fetch("/admin/casa/catalog", { headers: { [casaRequestHeader]: casaRequestValue } })
  const body = (await response.json()) as { ok?: boolean; categories?: Category[]; products?: Product[]; published?: boolean }
  if (!response.ok || !body.ok) throw new Error(response.status === 403 ? "No tienes permiso para la carta." : "No se pudo leer la carta.")
  return body
}

async function send(payload: Record<string, unknown>) {
  const response = await fetch("/admin/casa/catalog", { method: "POST", headers, body: JSON.stringify(payload) })
  if (!response.ok) throw new Error(response.status === 403 ? "No tienes permiso para esta acción." : "No se pudo guardar.")
}

function CasaCatalogBoard() {
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [published, setPublished] = useState(false)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [sortOrder, setSortOrder] = useState(1)
  const [productName, setProductName] = useState("")
  const [productDescription, setProductDescription] = useState("")
  const [price, setPrice] = useState(0)
  const [categoryId, setCategoryId] = useState("")
  const [featured, setFeatured] = useState(false)

  async function refresh() {
    const body = await load()
    setCategories(body.categories ?? [])
    setProducts(body.products ?? [])
    setPublished(Boolean(body.published))
    setCategoryId((current) => current || body.categories?.[0]?.id || "")
  }

  useEffect(() => {
    let gone = false
    load()
      .then((body) => {
        if (gone) return
        setCategories(body.categories ?? [])
        setProducts(body.products ?? [])
        setPublished(Boolean(body.published))
        setCategoryId(body.categories?.[0]?.id ?? "")
      })
      .catch((caught: unknown) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "No se pudo leer la carta.")
      })
    return () => {
      gone = true
    }
  }, [])

  async function act(payload: Record<string, unknown>) {
    setPending(true)
    setError("")
    try {
      await send(payload)
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-2">
        <Heading as="h1" size="h3">Carta</Heading>
        <Text tone="muted">Los cambios quedan en Casa y se publican aparte, en /casa/carta. Las fotografías siguen pendientes.</Text>
      </header>
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
      <form
        className="admin-sheet flex flex-col gap-3 rounded-2xl p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void act({ action: "category-create", name, description, sortOrder })
        }}
      >
        <h2 className="font-heading text-lg font-bold text-olive">Nueva categoría</h2>
        <FieldLabel htmlFor="casa-category-name">Nombre</FieldLabel>
        <Input id="casa-category-name" value={name} className="min-h-11 bg-cream" onChange={(event) => setName(event.target.value)} />
        <FieldLabel htmlFor="casa-category-description">Descripción</FieldLabel>
        <Input id="casa-category-description" value={description} className="min-h-11 bg-cream" onChange={(event) => setDescription(event.target.value)} />
        <FieldLabel htmlFor="casa-category-order">Orden</FieldLabel>
        <Input id="casa-category-order" inputMode="numeric" value={String(sortOrder)} className="min-h-11 bg-cream" onChange={(event) => setSortOrder(Number(event.target.value))} />
        <Button type="submit" className="min-h-11" loading={pending}>Agregar categoría</Button>
      </form>
      <ul className="flex flex-col gap-2">
        {categories.map((category) => (
          <li key={category.id} className="admin-sheet flex flex-col gap-2 rounded-2xl p-4">
            <p className="font-heading text-lg font-bold text-olive">{category.name}</p>
            <p className="text-sm text-olive-muted">{category.isVisible ? "Visible" : "Oculta"} · orden {category.sortOrder}</p>
            <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "category-update", id: category.id, name: category.name, description: category.description, sortOrder: category.sortOrder, active: category.active, isVisible: !category.isVisible })}>
              {category.isVisible ? "Ocultar" : "Mostrar"}
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="admin-sheet flex flex-col gap-3 rounded-2xl p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void act({
            action: "product-create",
            name: productName,
            description: productDescription,
            priceClp: price,
            categoryId,
            availability: "available",
            isFeatured: featured,
            isVisible: true,
            sortOrder: 1,
          })
        }}
      >
        <h2 className="font-heading text-lg font-bold text-olive">Nuevo producto</h2>
        <FieldLabel htmlFor="casa-product-name">Nombre</FieldLabel>
        <Input id="casa-product-name" value={productName} className="min-h-11 bg-cream" onChange={(event) => setProductName(event.target.value)} />
        <FieldLabel htmlFor="casa-product-description">Descripción</FieldLabel>
        <Input id="casa-product-description" value={productDescription} className="min-h-11 bg-cream" onChange={(event) => setProductDescription(event.target.value)} />
        <FieldLabel htmlFor="casa-product-price">Precio</FieldLabel>
        <Input id="casa-product-price" inputMode="numeric" value={String(price)} className="min-h-11 bg-cream" onChange={(event) => setPrice(Number(event.target.value))} />
        <FieldLabel htmlFor="casa-product-category">Categoría</FieldLabel>
        <select id="casa-product-category" className="min-h-11 rounded-xl border border-olive-soft bg-cream px-3 text-olive" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-olive">
          <input type="checkbox" checked={featured} onChange={(event) => setFeatured(event.target.checked)} />
          Destacado
        </label>
        <Button type="submit" className="min-h-11" loading={pending}>Agregar producto</Button>
      </form>
      <ul className="flex flex-col gap-2">
        {products.map((product) => (
          <li key={product.id} className="admin-sheet flex flex-col gap-2 rounded-2xl p-4">
            <p className="font-heading text-lg font-bold text-olive">{product.name}</p>
            <p className="text-sm text-olive-muted">${product.priceClp.toLocaleString("es-CL")} · {product.availability === "available" ? "Disponible" : "Agotado"}{product.isFeatured ? " · Destacado" : ""}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "product-update", ...product, availability: product.availability === "available" ? "unavailable" : "available" })}>
                {product.availability === "available" ? "Marcar agotado" : "Marcar disponible"}
              </Button>
              <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void act({ action: "product-update", ...product, isFeatured: !product.isFeatured })}>
                {product.isFeatured ? "Quitar destacado" : "Destacar"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button type="button" className="min-h-11" loading={pending} onClick={() => void act({ action: "publish" })}>
        {published ? "Publicar de nuevo en /casa/carta" : "Publicar en /casa/carta"}
      </Button>
    </section>
  )
}

export { CasaCatalogBoard }
