import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";

import {
  BarraLateralDelMostrador,
  PestaniasDelMostrador,
} from "@/components/comerciante/app-del-mostrador";
import { InicialDeLocal } from "@/components/tucus/billetera";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = {
  title: { default: "Canjear", template: "%s · Mostrador" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#145ACB",
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

/**
 * El marco del mostrador: la caja de Tucus, «Canjear» y el QR de la caja.
 *
 * Es parte del panel —misma dirección, mismas verificaciones— pero se usa de
 * pie, con un vecino enfrente, casi siempre desde el celular. Por eso no lleva
 * el encabezado del sitio ni el del panel: es una app, con el mismo dibujo
 * que la app de Tucus del vecino (`app-del-mostrador`), y lo que hay que ver
 * —a quién se le carga, el teclado y el botón de confirmar— entra sin
 * deslizar. Vive en su propio grupo de rutas, `(mostrador)`, y el resto del
 * panel en `(gestion)`: los paréntesis no cambian ninguna URL.
 *
 * Igual que el otro marco, confirma contra la base que quien entra sea
 * COMERCIANTE y tenga un comercio.
 */
export default async function LayoutDelMostrador({
  children,
}: {
  children: ReactNode;
}) {
  const { comercio } = await contextoDelPanel();

  return (
    <div className="min-h-dvh bg-[#F3F5F9] lg:flex">
      <BarraLateralDelMostrador
        local={comercio.nombre}
        inicial={<InicialDeLocal id={comercio.id} nombre={comercio.nombre} />}
      />
      <main className="relative mx-auto min-h-dvh w-full max-w-md pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:max-w-5xl lg:px-10 lg:py-8">
        {children}
      </main>
      <Suspense>
        <PestaniasDelMostrador />
      </Suspense>
    </div>
  );
}
