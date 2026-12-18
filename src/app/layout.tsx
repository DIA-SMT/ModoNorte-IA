import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense, type ReactNode } from "react";

import { Migue } from "@/components/migue/migue";

import "./globals.css";

/*
  Las tipografías viven en `src/fuentes/`, dentro del repo, igual que en FerIA:
  el build no sale a internet por ellas y el navegador del vecino nunca le pide
  nada a Google. Licencias (SIL OFL 1.1) al lado de cada archivo.
*/

/**
 * Poppins, para todo: títulos y texto corrido. Es la tipografía que pidió la
 * Dirección para el sitio, la misma familia de las piezas de comunicación
 * municipal.
 */
const poppins = localFont({
  src: [
    { path: "../fuentes/poppins-latin-300-normal.woff2", weight: "300", style: "normal" },
    { path: "../fuentes/poppins-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fuentes/poppins-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "../fuentes/poppins-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fuentes/poppins-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fuentes/poppins-latin-600-italic.woff2", weight: "600", style: "italic" },
    { path: "../fuentes/poppins-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--fuente-institucional",
  display: "swap",
});

const URL_BASE = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3004";

export const metadata: Metadata = {
  metadataBase: new URL(URL_BASE),
  title: {
    default: "Mercado del Norte — San Miguel de Tucumán",
    template: "%s · Mercado del Norte",
  },
  description:
    "El Mercado del Norte vuelve a abrir sus puertas. Conocé su historia, el nuevo edificio y el ecosistema digital que conecta a vecinos, comerciantes y Municipalidad.",
  applicationName: "Mercado del Norte",
  authors: [{ name: "Municipalidad de San Miguel de Tucumán" }],
  openGraph: {
    type: "website",
    locale: "es_AR",
    siteName: "Mercado del Norte",
    title: "Mercado del Norte — San Miguel de Tucumán",
    description:
      "Historia, presente y futuro del mercado más querido de la ciudad.",
  },
  // Apagada hasta que el contenido esté validado por la Municipalidad.
  robots: {
    index: process.env.PERMITIR_INDEXACION === "true",
    follow: process.env.PERMITIR_INDEXACION === "true",
  },
};

export const viewport: Viewport = {
  themeColor: "#051737",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR" className={poppins.variable}>
      <body className="min-h-dvh">
        {children}
        {/* Migue, el asistente, en todo el sitio y en las apps (src/components/migue/migue.tsx). */}
        <Suspense fallback={null}>
          <Migue />
        </Suspense>
      </body>
    </html>
  );
}
