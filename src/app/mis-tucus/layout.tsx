import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { BarraDeLaApp, BarraLateral } from "@/components/tucus/app/barra-de-la-app";
import { LuzAmbiental } from "@/components/tucus/app/escena";
import { AlertaDeInstalacion, CapturaDeInstalacion } from "@/components/tucus/app/instalar-app";
import { CAPTURA_TEMPRANA_DE_INSTALACION } from "@/lib/instalacion";

/*
  «Mis Tucus» es una app dentro del sitio: sin el encabezado del Mercado, a lo
  ancho del celular, con su barra de abajo, y se puede instalar en la pantalla
  de inicio (el manifiesto la abre en `/mis-tucus`, sin la barra del
  navegador). En la computadora no imita un celular: las secciones pasan a una
  barra lateral y las pantallas se acomodan a lo ancho.
*/

export const metadata: Metadata = {
  title: { default: "Tucus", template: "%s · Tucus" },
  manifest: "/tucus/app.webmanifest",
  appleWebApp: { capable: true, title: "Tucus", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/tucus/icono-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/tucus/icono-apple.png", sizes: "180x180" }],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#145ACB",
  viewportFit: "cover",
};

export default function AppDeTucus({ children }: { children: ReactNode }) {
  return (
    <div className="app-mercado min-h-dvh lg:flex">
      <LuzAmbiental />
      {/* Antes que nada: el aviso de «se puede instalar» puede llegar antes que la app. */}
      <script dangerouslySetInnerHTML={{ __html: CAPTURA_TEMPRANA_DE_INSTALACION }} />
      <BarraLateral />
      <main className="relative mx-auto min-h-dvh w-full max-w-md pb-[calc(8rem+env(safe-area-inset-bottom))] lg:max-w-6xl lg:px-10 lg:py-8">
        {children}
      </main>
      <BarraDeLaApp />
      <CapturaDeInstalacion />
      <AlertaDeInstalacion />
    </div>
  );
}
