import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { IconoFlechaIzquierda } from "@/components/ui/iconos";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = {
  title: { default: "Canjear", template: "%s · Panel de tu local" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * El marco del mostrador: la pantalla de «Canjear».
 *
 * Es parte del panel —misma dirección, mismas verificaciones— pero no lleva
 * su encabezado: el nombre del local en grande, el estado del alta y las
 * pestañas ocupan media pantalla de un celular, y esta página se usa de pie,
 * con un vecino enfrente. Lo que hay que ver —qué se canjea y el botón de
 * confirmar— tiene que entrar sin deslizar. Por eso vive en su propio grupo de
 * rutas, `(mostrador)`, y el resto del panel en `(gestion)`: los paréntesis no
 * cambian ninguna URL.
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
      sesion={<SesionEnBarra sesion={sesion} volverA="/negocios/panel/canjear" />}
    >
      <div className="mx-auto max-w-xl px-4 pt-2 pb-24 sm:pt-8">
        <div className="flex items-center justify-between gap-4 text-sm">
          <Link
            href="/negocios/panel"
            className="inline-flex shrink-0 items-center gap-1.5 py-1.5 font-medium text-slate-600 transition-colors duration-300 hover:text-tinta-900"
          >
            <IconoFlechaIzquierda className="size-4" />
            Panel
          </Link>
          <p className="min-w-0 truncate text-slate-500">{comercio.nombre}</p>
        </div>

        <div className="mt-2 sm:mt-6">{children}</div>
      </div>
    </CascaronPlataforma>
  );
}
