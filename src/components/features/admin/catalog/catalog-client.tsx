"use client"

import { createContext, useContext, type ReactNode } from "react"

import { postCatalog as restaurantPostCatalog, postCatalogPhoto as restaurantPostCatalogPhoto, type CatalogResult } from "./catalog-requests"

type CatalogApi = {
  postCatalog: (body: unknown) => Promise<CatalogResult>
  postCatalogPhoto: (productId: string, file: File) => Promise<CatalogResult>
}

const restaurantCatalogApi: CatalogApi = {
  postCatalog: restaurantPostCatalog,
  postCatalogPhoto: restaurantPostCatalogPhoto,
}

const CatalogApiContext = createContext<CatalogApi>(restaurantCatalogApi)

function CatalogApiProvider({ value, children }: { value: CatalogApi; children: ReactNode }) {
  return <CatalogApiContext.Provider value={value}>{children}</CatalogApiContext.Provider>
}

function useCatalogApi() {
  return useContext(CatalogApiContext)
}

export { CatalogApiProvider, restaurantCatalogApi, useCatalogApi }
export type { CatalogApi, CatalogResult }