import { publicWhatsappVenues } from "@/lib/public-venues"

const maintenanceTitle = "Estamos mejorando nuestra web"
const maintenanceFooter = "Gracias por tu paciencia. ¡Nos vemos pronto!"

function maintenanceBody() {
  return publicWhatsappVenues().length > 1
    ? "Mientras tanto, puedes comunicarte directamente con nuestros locales."
    : "Mientras tanto, puedes comunicarte directamente con el Restaurant."
}

function maintenanceDocumentHtml() {
  const venues = publicWhatsappVenues()
  const button = (label: string, href: string) =>
    `<a href="${href}" class="btn"><span aria-hidden="true">💬</span> ${label}</a>`
  const buttons = venues
    .map((venue) => button(venue.id === "casa" ? "WhatsApp Casa PIÙ" : "WhatsApp Restaurant PIÙ", venue.href))
    .join("")

  return `<!DOCTYPE html>
<html lang="es-CL">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Mantenimiento · PIÙ</title>
  <style>
    :root { color-scheme: light; }
  body { margin: 0; min-height: 100svh; display: flex; align-items: center; justify-content: center;
    background: #f5f1e8; color: #3d4435; font-family: system-ui, sans-serif; padding: 2.5rem 1.25rem; }
  .wrap { max-width: 28rem; width: 100%; text-align: center; }
  .logo { width: 10.5rem; height: auto; }
  .tag { margin: 0.5rem 0 0; font-size: 0.7rem; letter-spacing: 0.22em; text-transform: uppercase; color: #a85f3b; font-weight: 600; }
  .icon { margin: 2rem auto; width: 7rem; height: 7rem; border-radius: 9999px; border: 1px solid #d8d4cb;
    display: flex; align-items: center; justify-content: center; font-size: 3rem; background: #faf8f4; }
  h1 { margin: 0; font-size: 1.5rem; font-weight: 800; line-height: 1.25; }
  p { margin: 1rem 0 0; line-height: 1.6; font-size: 1rem; color: #4a5242; }
  .actions { margin-top: 2rem; display: flex; flex-direction: column; gap: 0.75rem; }
  .btn { display: inline-flex; min-height: 3rem; align-items: center; justify-content: center; gap: 0.5rem;
    border-radius: 9999px; background: #3d4435; color: #f5f1e8; text-decoration: none; font-weight: 600; font-size: 0.875rem; padding: 0.75rem 1.25rem; }
  .foot { margin-top: 2.5rem; font-size: 0.875rem; color: #6b7263; }
  .login { margin-top: 1.5rem; font-size: 0.875rem; }
  .login a { color: #a85f3b; font-weight: 600; }
  </style>
</head>
<body>
  <main class="wrap">
    <img class="logo" src="/logos/logopiu.png" width="168" height="72" alt="PIÙ" />
    <p class="tag">Pizza &amp; Dolce</p>
    <div class="icon" aria-hidden="true">♨</div>
    <h1>${maintenanceTitle}</h1>
    <p>${maintenanceBody()}</p>
    <div class="actions">${buttons}</div>
    <p class="foot">${maintenanceFooter}</p>
    <p class="login"><a href="/admin/login">Acceso del equipo</a></p>
  </main>
</body>
</html>`
}

const maintenanceNoStoreHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "text/html; charset=utf-8",
  "Retry-After": "3600",
} as const

export { maintenanceBody, maintenanceDocumentHtml, maintenanceFooter, maintenanceNoStoreHeaders, maintenanceTitle }