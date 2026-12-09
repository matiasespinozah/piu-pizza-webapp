"use client"

import * as React from "react"

const ProductImagePlaceholderContext = React.createContext<string | undefined>(undefined)

function ProductImagePlaceholderProvider({ src, children }: { src: string; children: React.ReactNode }) {
  return <ProductImagePlaceholderContext.Provider value={src}>{children}</ProductImagePlaceholderContext.Provider>
}

function useProductImagePlaceholder() {
  return React.useContext(ProductImagePlaceholderContext)
}

export { ProductImagePlaceholderProvider, useProductImagePlaceholder }