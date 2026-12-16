import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { BarraDelMostrador, PestaniasDelMostrador } from "@/components/comerciante/app-del-mostrador";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { IconoFlechaIzquierda } from "@/components/ui/iconos";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = {
  title: { default: "Canjear", template: "%s · Panel de tu local" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#145ACB",
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

/**
 * El marco del mostrador: la caja de Tucus y «Canjear».
 *
 * Es parte del panel —misma dirección, mismas verificaciones— pero no lleva
 * su encabezado: el nombre del local en grande, el estado del alta y las
 * pestañas ocupan media pantalla de un celular, y estas páginas se usan de
 * pie, con un vecino enfrente. Lo que hay que ver —a quién se le carga, el
 * teclado y el botón de confirmar— tiene que entrar sin deslizar. Por eso
 * viven en su propio grupo de rutas, `(mostrador)`, y el resto del panel en
 * `(gestion)`: los paréntesis no cambian ninguna URL.
 *
 * En el celular es una app: sin el encabezado ni el pie del sitio, con una
 * barra arriba y pestañas abajo (`app-del-mostrador`). Desde 1024 px, el
 * marco del sitio, como el resto del panel.
 *
 * Igual que el otro marco, confirma contra la base que quien entra sea
 * COMERCIANTE y tenga un comercio.
 */
export default async function LayoutDelMostrador({
  children,
}: {
  children: ReactNode;
}) {
  const { sesion, comercio } = await contextoDelPanel();

  return (
    <CascaronPlataforma
      seccion="negocios"
      marcoSoloEnEscritorio
      sesion={<SesionEnBarra sesion={sesion} volverA="/negocios/panel/canjear" />}
    >
      <div className="min-h-dvh bg-[#F3F5F9] lg:min-h-0 lg:bg-transparent">
        <BarraDelMostrador local={comercio.nombre} />
        <div className="mx-auto max-w-xl px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pt-8 lg:pb-24">
          <div className="hidden items-center justify-between gap-4 text-sm lg:flex">
            <Link
              href="/negocios/panel"
              className="inline-flex shrink-0 items-center gap-1.5 py-1.5 font-medium text-slate-600 transition-colors duration-300 hover:text-tinta-900"
            >
              <IconoFlechaIzquierda className="size-4" />
              Panel
            </Link>
            <p className="min-w-0 truncate text-slate-500">{comercio.nombre}</p>
          </div>

          <div className="lg:mt-6">{children}</div>
        </div>
        <Suspense>
          <PestaniasDelMostrador />
        </Suspense>
      </div>
    </CascaronPlataforma>
  );
}
