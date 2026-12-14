"use client"

import { useEffect, useState } from "react"
import { ArrowLeftIcon, BanIcon, ChevronRightIcon, EyeOffIcon, ImageOffIcon, LayoutGridIcon, PizzaIcon, PlusIcon, SearchIcon, type LucideIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { formatCLP } from "@/components/ui/price"
import { Heading, Text } from "@/components/ui/typography"
import { ProductImage } from "@/components/features/menu/product-image"
import { postCasaCatalogPhoto } from "@/components/features/casa/admin/casa-catalog-requests"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

import "@/components/features/admin/admin-shell.css"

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
  imageUrl?: string | null
}
type View = "home" | "products" | "categories"
type Shortcut = "none" | "soldOut" | "hidden" | "noPhoto"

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
  const [view, setView] = useState<View>("products")
  const [query, setQuery] = useState("")
  const [categoryId, setCategoryId] = useState("all")
  const [shortcut, setShortcut] = useState<Shortcut>("none")
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")
  const [pending, setPending] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)

  async function refresh(message = "") {
    const body = await load()
    setCategories(body.categories ?? [])
    setProducts(body.products ?? [])
    setPublished(Boolean(body.published))
    if (message) setStatus(message)
  }

  useEffect(() => {
    let gone = false
    load()
      .then((body) => {
        if (gone) return
        setCategories(body.categories ?? [])
        setProducts(body.products ?? [])
        setPublished(Boolean(body.published))
      })
      .catch((caught: unknown) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "No se pudo leer la carta.")
      })
    return () => {
      gone = true
    }
  }, [])

  function visibilityMessage(product: Product, nextVisible: boolean) {
    if (!nextVisible) return `${product.name} quedó oculto en la web.`
    if (shortcut === "hidden") {
      return `${product.name} volvió a la carta y salió de Ocultos. Búscalo en Todos. En el sitio puede tardar unos minutos.`
    }
    return `${product.name} volvió a la carta. En el sitio puede tardar unos minutos.`
  }

  async function act(payload: Record<string, unknown>, message = "") {
    setPending(true)
    setError("")
    try {
      await send(payload)
      await refresh(message)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  async function toggleVisibility(product: Product) {
    const nextVisible = !product.isVisible
    await act({ action: "product-update", ...product, isVisible: nextVisible }, visibilityMessage(product, nextVisible))
  }

  const names = new Map(categories.map((category) => [category.id, category.name]))
  const visibleProducts = products.filter((product) => {
    if (categoryId !== "all" && product.categoryId !== categoryId) return false
    if (shortcut === "soldOut" && product.availability !== "unavailable") return false
    if (shortcut === "hidden" && product.isVisible) return false
    if (shortcut === "noPhoto" && product.imageUrl) return false
    if (query && !product.name.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es"))) return false
    return true
  })
  const soldOut = products.filter((product) => product.availability === "unavailable").length
  const hidden = products.filter((product) => !product.isVisible).length
  const noPhoto = products.filter((product) => !product.imageUrl).length
  const defaultCategoryId = categories.find((category) => category.active)?.id ?? categories[0]?.id ?? ""

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-4 lg:max-w-[76rem]">
      {view === "home" ? (
        <header className="flex flex-col gap-1">
          <Heading as="h1" size="h3">Carta</Heading>
          <Text tone="muted">Elige qué quieres revisar.</Text>
        </header>
      ) : (
        <header className="flex min-w-0 flex-col gap-3">
          <Button type="button" variant="ghost" size="sm" className="-ml-3 self-start" onClick={() => setView(view === "categories" ? "products" : "home")}>
            <ArrowLeftIcon aria-hidden />
            Carta
          </Button>
          <div className="flex min-w-0 items-end justify-between gap-3">
            <div className="min-w-0">
              <Heading as="h1" size="h3">{view === "categories" ? "Categorías" : "Carta"}</Heading>
              <Text tone="muted">{view === "categories" ? "Nombre y visibilidad." : `${visibleProducts.length} de ${products.length}`}</Text>
            </div>
            {view === "products" ? (
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="secondary" className="h-11" loading={pending} onClick={() => void act({ action: "publish" }, "Carta actualizada en la web.")} title="Los cambios ya se publican al guardar. Úsalo solo si algo no se reflejó.">
                  Actualizar web
                </Button>
                <Button type="button" variant="accent" className="h-11" onClick={() => setAddOpen(true)}><PlusIcon aria-hidden />Agregar</Button>
              </div>
            ) : null}
          </div>
        </header>
      )}
      {status ? <p className="rounded-xl bg-olive-hover px-4 py-3 text-base font-semibold">{status}</p> : null}
      {error ? <p role="alert" className="rounded-xl border border-olive-soft px-4 py-3 text-base">{error}</p> : null}
      {view === "home" ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <SectionTile icon={PizzaIcon} title="Productos" value={products.length} detail="Precio, foto, descripción y disponibilidad" onClick={() => setView("products")} />
            <SectionTile icon={LayoutGridIcon} title="Categorías" value={categories.length} detail="Nombre y visibilidad en la carta" onClick={() => setView("categories")} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <ShortcutTile icon={BanIcon} label="Agotados" value={soldOut} onClick={() => { setShortcut("soldOut"); setView("products") }} />
            <ShortcutTile icon={EyeOffIcon} label="Ocultos" value={hidden} onClick={() => { setShortcut("hidden"); setView("products") }} />
            <ShortcutTile icon={ImageOffIcon} label="Sin foto" value={noPhoto} onClick={() => { setShortcut("noPhoto"); setView("products") }} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button type="button" variant="secondary" size="lg" disabled={!defaultCategoryId} onClick={() => setAddOpen(true)}>
              <PlusIcon aria-hidden />
              Nuevo producto
            </Button>
            <Button type="button" variant="secondary" size="lg" onClick={() => setView("categories")}>
              <PlusIcon aria-hidden />
              Añadir nueva categoría
            </Button>
          </div>
        </div>
      ) : null}
      {view === "categories" ? (
        <div className="flex flex-col gap-3">
          <CategoryCreate pending={pending} onCreate={(input) => act({ action: "category-create", ...input })} />
          <ol className="flex flex-col gap-2" aria-label="Categorías de la carta">
            {categories.map((category) => {
              const count = products.filter((product) => product.categoryId === category.id).length
              return (
                <li key={category.id} className="flex min-w-0 items-stretch gap-2 rounded-2xl border border-olive-line bg-surface-raised p-2">
                  <button type="button" className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-1 rounded-xl px-2 text-left" onClick={() => { setCategoryId(category.id); setView("products") }}>
                    <span className="w-full truncate font-heading text-lg leading-tight font-bold">{category.name}</span>
                    <span className="font-label text-sm text-olive-muted">{count} {count === 1 ? "producto" : "productos"}</span>
                    <span className="text-xs text-olive-muted">{category.isVisible ? "Visible" : "Oculta"}</span>
                  </button>
                  <Button type="button" variant="secondary" size="sm" className="h-11 px-3" disabled={pending} onClick={() => void act({ action: "category-update", id: category.id, name: category.name, description: category.description, sortOrder: category.sortOrder, active: category.active, isVisible: !category.isVisible })}>
                    {category.isVisible ? "Ocultar" : "Mostrar"}
                  </Button>
                </li>
              )
            })}
          </ol>
        </div>
      ) : null}
      {view === "products" ? (
        <div className="flex flex-col gap-4">
          <div className="relative">
            <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-olive-muted" />
            <Input type="search" aria-label="Buscar producto" className="h-12 pl-10" value={query} placeholder="Buscar por nombre" onChange={(event) => setQuery(event.target.value)} />
          </div>
          <div className="min-w-0 overflow-x-auto pb-1">
            <div className="flex w-max gap-2" role="group" aria-label="Categoría">
              <Chip pressed={categoryId === "all"} onClick={() => setCategoryId("all")}>Todas</Chip>
              {categories.map((category) => <Chip key={category.id} pressed={categoryId === category.id} onClick={() => setCategoryId(category.id)}>{category.name}</Chip>)}
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap gap-2" role="group" aria-label="Estado">
            <Chip pressed={shortcut === "none"} onClick={() => setShortcut("none")}>Todos</Chip>
            <Chip pressed={shortcut === "soldOut"} onClick={() => setShortcut("soldOut")}>Agotados</Chip>
            <Chip pressed={shortcut === "hidden"} onClick={() => setShortcut("hidden")}>Ocultos</Chip>
            <Chip pressed={shortcut === "noPhoto"} onClick={() => setShortcut("noPhoto")}>Sin foto</Chip>
            <Chip pressed={false} onClick={() => setView("categories")}>Categorías</Chip>
          </div>
          {visibleProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-olive-soft px-4 py-10 text-center"><Text>No hay productos con ese filtro.</Text></div>
          ) : (
            <>
              <ul className="flex flex-col gap-3 lg:hidden">
                {visibleProducts.map((product) => (
                  <li key={product.id}>
                    <article className="admin-card flex min-w-0 flex-col gap-3 p-3">
                      <button type="button" className="text-left" onClick={() => setEditing(product)}>
                        <span className="block truncate text-xs text-olive-muted">{names.get(product.categoryId) ?? "Sin categoría"}</span>
                        <span className="block truncate font-heading text-base font-bold">{product.name}</span>
                        <span className="mt-1 block font-label text-sm font-bold text-olive">{formatCLP(product.priceClp)}</span>
                      </button>
                      <button type="button" role="switch" aria-checked={product.availability === "available"} className="flex h-11 items-center justify-between rounded-xl bg-cream px-3 text-sm font-semibold text-olive" disabled={pending} onClick={() => void act({ action: "product-update", ...product, availability: product.availability === "available" ? "unavailable" : "available" })}>
                        <span>{product.availability === "available" ? "Disponible" : "Agotado"}</span>
                        <span className={cn("relative h-7 w-12 rounded-full", product.availability === "available" ? "bg-status-good-solid" : "bg-olive-soft")}>
                          <span className={cn("absolute top-0.5 size-6 rounded-full bg-cream shadow-tactile", product.availability === "available" ? "right-0.5" : "left-0.5")} />
                        </span>
                      </button>
                      <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void toggleVisibility(product)}>{product.isVisible ? "Ocultar" : "Mostrar"}</Button>
                    </article>
                  </li>
                ))}
              </ul>
              <div className="admin-card hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[40rem] text-sm">
                  <caption className="sr-only">Productos de la carta</caption>
                  <thead>
                    <tr className="border-b border-olive-line text-left text-xs text-olive-muted">
                      <th className="px-4 py-3 font-semibold">Producto</th>
                      <th className="px-3 py-3 font-semibold">Categoría</th>
                      <th className="px-3 py-3 font-semibold">Precio</th>
                      <th className="px-3 py-3 font-semibold">Disponibilidad</th>
                      <th className="px-3 py-3 font-semibold">Visibilidad</th>
                      <th className="px-4 py-3 text-right font-semibold">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleProducts.map((product) => (
                      <tr key={product.id} className="border-b border-olive-line/70 last:border-b-0">
                        <td className="px-4 py-3">
                          <button type="button" className="text-left" onClick={() => setEditing(product)}>
                            <span className="block font-heading font-bold text-olive">{product.name}</span>
                            <span className="block max-w-64 truncate text-xs text-olive-muted">{product.description}</span>
                          </button>
                        </td>
                        <td className="px-3 py-3 text-olive-strong">{names.get(product.categoryId) ?? "Sin categoría"}</td>
                        <td className="px-3 py-3 font-semibold text-olive">{formatCLP(product.priceClp)}</td>
                        <td className="px-3 py-3">
                          <button type="button" className="h-11 text-sm font-semibold text-olive underline-offset-4 hover:underline" disabled={pending} onClick={() => void act({ action: "product-update", ...product, availability: product.availability === "available" ? "unavailable" : "available" })}>
                            {product.availability === "available" ? "Disponible" : "Agotado"}
                          </button>
                        </td>
                        <td className="px-3 py-3 text-olive-strong">{product.isVisible ? "Visible" : "Oculto"}</td>
                        <td className="px-4 py-3 text-right">
                          <Button type="button" variant="ghost" size="sm" className="h-11" disabled={pending} onClick={() => setEditing(product)}>Editar</Button>
                          <Button type="button" variant="ghost" size="sm" className="h-11" disabled={pending} onClick={() => void toggleVisibility(product)}>{product.isVisible ? "Ocultar" : "Mostrar"}</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : null}
      <ProductDialog key="new" open={addOpen} categories={categories} product={null} pending={pending} onOpenChange={setAddOpen} onSave={(input) => { setAddOpen(false); void act({ action: "product-create", ...input, availability: "available", isVisible: true, sortOrder: 1 }, "Producto agregado.") }} />
      {editing ? <ProductDialog key={editing.id} open categories={categories} product={editing} pending={pending} onOpenChange={(next) => { if (!next) setEditing(null) }} onSave={(input) => { const current = editing; setEditing(null); void act({ action: "product-update", ...current, ...input }, "Producto guardado.") }} /> : null}
    </div>
  )
}

function CategoryCreate({ pending, onCreate }: { pending: boolean; onCreate: (input: { name: string; description: string; sortOrder: number }) => void }) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  return (
    <form className="admin-card flex flex-col gap-3 p-4" onSubmit={(event) => { event.preventDefault(); onCreate({ name, description, sortOrder: 1 }); setName(""); setDescription("") }}>
      <h2 className="font-heading text-lg font-bold text-olive">Nueva categoría</h2>
      <FieldLabel htmlFor="casa-category-name">Nombre</FieldLabel>
      <Input id="casa-category-name" value={name} className="admin-control" onChange={(event) => setName(event.target.value)} required />
      <FieldLabel htmlFor="casa-category-description">Descripción</FieldLabel>
      <Input id="casa-category-description" value={description} className="admin-control" onChange={(event) => setDescription(event.target.value)} />
      <Button type="submit" className="h-11 self-start" loading={pending}>Añadir nueva categoría</Button>
    </form>
  )
}

function ProductDialog({ open, categories, product, pending, onOpenChange, onSave }: { open: boolean; categories: Category[]; product: Product | null; pending: boolean; onOpenChange: (open: boolean) => void; onSave: (input: { name: string; description: string; priceClp: number; categoryId: string; isFeatured: boolean }) => void }) {
  const [name, setName] = useState(product?.name ?? "")
  const [description, setDescription] = useState(product?.description ?? "")
  const [price, setPrice] = useState(String(product?.priceClp ?? 0))
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categories[0]?.id ?? "")
  const [featured, setFeatured] = useState(product?.isFeatured ?? false)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{product ? "Editar producto" : "Agregar producto"}</DialogTitle>
          <DialogDescription>Un producto entra en una categoría que ya existe.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); onSave({ name, description, priceClp: Number(price), categoryId, isFeatured: featured }) }}>
          <Input aria-label="Nombre" value={name} className="admin-control" onChange={(event) => setName(event.target.value)} required />
          <Input aria-label="Descripción" value={description} className="admin-control" onChange={(event) => setDescription(event.target.value)} />
          <Input aria-label="Precio" inputMode="numeric" value={price} className="admin-control" onChange={(event) => setPrice(event.target.value)} />
          <select aria-label="Categoría" className="admin-control" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-olive">
            <input type="checkbox" checked={featured} onChange={(event) => setFeatured(event.target.checked)} />
            Destacado
          </label>
          <Button type="submit" className="h-11" loading={pending}>{product ? "Guardar" : "Agregar producto"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SectionTile({ icon: Icon, title, value, detail, onClick }: { icon: LucideIcon; title: string; value: number; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-40 flex-col justify-between gap-6 rounded-2xl border border-olive-line bg-surface-raised p-5 text-left shadow-tactile outline-none transition-shadow hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="flex items-center justify-between">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Icon aria-hidden className="size-6" /></span>
        <ChevronRightIcon aria-hidden className="size-5 text-olive-muted transition-transform group-hover:translate-x-0.5" />
      </span>
      <span className="flex flex-col gap-1">
        <span className="flex items-baseline gap-2">
          <span className="font-heading text-2xl font-extrabold">{title}</span>
          <span className="font-label text-base text-olive-muted tabular-nums">{value}</span>
        </span>
        <span className="text-base text-olive-strong">{detail}</span>
      </span>
    </button>
  )
}

function ShortcutTile({ icon: Icon, label, value, onClick }: { icon: LucideIcon; label: string; value: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-28 flex-col justify-between gap-3 rounded-2xl border border-olive-line bg-surface-raised p-3 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-4"
    >
      <Icon aria-hidden className="size-5 text-olive-muted" />
      <span className="flex flex-col">
        <span className="font-heading text-2xl font-extrabold tabular-nums">{value}</span>
        <span className="text-sm text-olive-strong">{label}</span>
      </span>
    </button>
  )
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={cn("h-11 shrink-0 rounded-4xl border px-4 text-sm font-semibold whitespace-nowrap", pressed ? "border-transparent bg-primary text-primary-foreground" : "border-olive-soft bg-transparent hover:bg-olive-hover")}>
      {children}
    </button>
  )
}

export { CasaCatalogBoard }
