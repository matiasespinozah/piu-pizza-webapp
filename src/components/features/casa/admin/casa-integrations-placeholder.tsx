import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/typography"

const items = [
  { id: "drive", title: "Respaldo en Google Drive", detail: "Exportación programada de reservas. Pendiente de credenciales." },
  { id: "email", title: "Correo transaccional", detail: "Confirmaciones y recordatorios por SMTP. Pendiente de credenciales." },
  { id: "whatsapp", title: "WhatsApp Business", detail: "Avisos al cliente por plantillas aprobadas. Pendiente de credenciales." },
] as const

function CasaIntegrationsPlaceholder() {
  return (
    <section className="admin-card flex flex-col gap-3 p-4 lg:col-span-2">
      <h2 className="font-heading text-lg font-bold text-olive">Integraciones</h2>
      <Text size="sm" tone="muted">
        Los conectores quedan listos en la arquitectura, pero no se activan ni simulan envíos hasta configurar secretos en el servidor.
      </Text>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 rounded-xl bg-cream px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              <span className="block text-sm font-semibold text-olive">{item.title}</span>
              <span className="block text-xs text-olive-muted">{item.detail}</span>
            </span>
            <Button type="button" variant="secondary" className="h-11 shrink-0" disabled title="Pendiente de credenciales">
              Próximamente
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export { CasaIntegrationsPlaceholder }