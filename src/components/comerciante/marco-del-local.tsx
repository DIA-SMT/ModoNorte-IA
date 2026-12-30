import type { EstadoComercio } from "@prisma/client";
import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";

import { BarraLateralDelLocal, PestaniasDelLocal } from "@/components/comerciante/app-del-mostrador";
import { LuzAmbiental } from "@/components/tucus/app/escena";
import { AlertaDeInstalacion, CapturaDeInstalacion } from "@/components/tucus/app/instalar-app";
import { InicialDeLocal } from "@/components/tucus/billetera";
import { CAPTURA_TEMPRANA_DE_INSTALACION } from "@/lib/instalacion";

/*
  El marco de «Mi local», la app del comerciante: sin el encabezado ni el menú
  del sitio, a lo ancho del celular y con su barra de abajo, como la app de
  Tucus del vecino. Se instala aparte, con su manifiesto y su ícono (la cara
  del Mercado de la moneda, sobre amarillo): son dos apps.

  Lo usan los dos grupos de rutas del panel —el mostrador y la gestión—, que
  sólo están separados para ordenar el código: para quien lo usa es una sola
  app.
*/

export const METADATOS_DE_MI_LOCAL: Metadata = {
  title: { default: "Mi local", template: "%s · Mi local" },
  manifest: "/tucus/local.webmanifest",
  appleWebApp: { capable: true, title: "Mi local", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/tucus/local-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/tucus/local-apple.png", sizes: "180x180" }],
  },
  robots: { index: false, follow: false },
};

export const VISTA_DE_MI_LOCAL: Viewport = {
  themeColor: "#145ACB",
  viewportFit: "cover",
};

export function MarcoDeMiLocal({
  comercio,
  children,
}: {
  comercio: { id: string; nombre: string; estado: EstadoComercio };
  children: ReactNode;
}) {
  return (
    <div className="app-mercado min-h-dvh lg:flex print:bg-white">
      <LuzAmbiental />
      {/* Antes que nada: el aviso de «se puede instalar» puede llegar antes que la app. */}
      <script dangerouslySetInnerHTML={{ __html: CAPTURA_TEMPRANA_DE_INSTALACION }} />
      <BarraLateralDelLocal
        local={comercio.nombre}
        estado={comercio.estado}
        inicial={<InicialDeLocal id={comercio.id} nombre={comercio.nombre} />}
      />
      <main className="relative mx-auto min-h-dvh w-full max-w-md min-w-0 pb-[calc(8rem+env(safe-area-inset-bottom))] lg:max-w-5xl lg:px-10 lg:py-8 print:max-w-none print:p-0">
        {children}
      </main>
      <Suspense>
        <PestaniasDelLocal estado={comercio.estado} />
      </Suspense>
      <CapturaDeInstalacion />
      <AlertaDeInstalacion app="local" />
    </div>
  );
}
