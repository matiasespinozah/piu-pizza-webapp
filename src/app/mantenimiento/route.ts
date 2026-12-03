import { maintenanceDocumentHtml, maintenanceNoStoreHeaders } from "@/lib/maintenance/document"

export function GET() {
  return new Response(maintenanceDocumentHtml(), { status: 503, headers: maintenanceNoStoreHeaders })
}