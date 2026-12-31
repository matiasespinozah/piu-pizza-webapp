import { NextResponse, type NextRequest } from "next/server"

import { casaPreviewEnabled, casaPublicSiteEnabled } from "@/lib/casa/preview"

const casaPublicAssets = new Set([
  "/exterior_casapiu.png",
  "/exterior_casapiu.mobile.png",
  "/roll_casapiu_desktop.png",
  "/roll_casapiu_mobile.png",
  "/terraza_casapiu.png",
  "/terraza_casapiu2.png",
  "/not_image_casa_piu.png",
])

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (casaPublicAssets.has(pathname) && !casaPublicSiteEnabled() && !casaPreviewEnabled()) {
    return new NextResponse(null, { status: 404 })
  }
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-pathname", pathname)
  return NextResponse.next({ request: { headers: requestHeaders } })
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico)$).*)",
    "/exterior_casapiu.png",
    "/exterior_casapiu.mobile.png",
    "/roll_casapiu_desktop.png",
    "/roll_casapiu_mobile.png",
    "/terraza_casapiu.png",
    "/terraza_casapiu2.png",
    "/not_image_casa_piu.png",
  ],
}