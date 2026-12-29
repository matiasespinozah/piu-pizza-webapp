import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Anybody, Roboto_Mono } from "next/font/google";
import { publicWhatsappVenues } from "@/lib/public-venues";
import { siteUrl } from "@/lib/site";
import { Analytics } from "@/components/features/analytics/analytics";
import { SiteAccess } from "@/components/features/layout/site-access";
import { cn } from "@/lib/utils";
import "./globals.css";

const anybody = Anybody({
  variable: "--font-anybody",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

const robotoMono = Roboto_Mono({
  variable: "--font-roboto-mono",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "PIÙ Pizza & Dolce",
  title: {
    default: "PIÙ — Pizza & Dolce",
    template: "%s · PIÙ",
  },
  description: "Pizza & Dolce.",
  openGraph: { siteName: "PIÙ Pizza & Dolce", locale: "es_CL", type: "website" },
};

// Mobile first: ancho del dispositivo, contenido bajo el notch con safe areas, sin bloquear el zoom.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e8e9d9",
};

function MaintenanceShell() {
  const venues = publicWhatsappVenues();
  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f5f1e8] px-5 py-10 text-center text-[#3d4435]">
      <div className="w-full max-w-md">
        <h1 className="text-2xl font-extrabold">Estamos mejorando nuestra web</h1>
        <p className="mt-4 leading-relaxed">
          {venues.length > 1
            ? "Mientras tanto, puedes comunicarte directamente con nuestros locales."
            : "Mientras tanto, puedes comunicarte directamente con el Restaurant."}
        </p>
        <div className="mt-8 flex flex-col gap-3">
          {venues.map((venue) => (
            <a
              key={venue.id}
              href={venue.href}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#3d4435] px-5 font-semibold text-[#f5f1e8]"
            >
              {venue.id === "casa" ? "WhatsApp Casa PIÙ" : "WhatsApp Restaurant PIÙ"}
            </a>
          ))}
        </div>
      </div>
    </main>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  const deployLocked = process.env.PIU_MAINTENANCE_DEPLOY_LOCK === "on";
  return (
    <html
      lang="es"
      className={cn("h-full antialiased", anybody.variable, robotoMono.variable)}
    >
      <body className="flex min-h-full flex-col">
        <Suspense fallback={deployLocked ? <MaintenanceShell /> : children}>
          <SiteAccess>{children}</SiteAccess>
        </Suspense>
        <Analytics />
      </body>
    </html>
  );
}
