import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NavegacionPanel } from "@/components/comerciante/navegacion-panel";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Badge } from "@/components/ui/badge";
import { ESTADOS_COMERCIO, TONO_ESTADO_COMERCIO } from "@/lib/etiquetas";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = {
  title: { default: "Panel de tu local", template: "%s · Panel de tu local" },
  robots: { index: false, follow: false },
};

// Todo el panel depende de quién mira: nada de acá se arma al compilar.
export const dynamic = "force-dynamic";

/**
 * El marco del panel del comerciante.
 *
 * Verifica acá —y cada página lo vuelve a pedir, con la misma consulta gracias
 * a `cache`— que quien entra sea COMERCIANTE y tenga un comercio. El
 * middleware ya filtró por el rol del token; esto lo confirma contra la base,
 * que es la que manda.
 *
 * El nombre del local y el estado de su alta van arriba en todas las páginas:
 * es lo primero que quiere saber quien entra, y con el alta pendiente o
 * rechazada cambia lo que puede hacer en cada una.
 */
export default async function LayoutDelPanel({
  children,
}: {
  children: ReactNode;
}) {
  const { sesion, comercio } = await contextoDelPanel();

  return (
    <CascaronPlataforma
      seccion="negocios"
      soloContenidoAlImprimir
      sesion={<SesionEnBarra sesion={sesion} volverA="/negocios/panel" />}
    >
      <div className="mx-auto max-w-7xl px-5 pt-8 sm:px-8 sm:pt-12 print:hidden">
        <p className="volanta text-municipal-600">Panel de tu local</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="titulo min-w-0 text-3xl break-words text-tinta-900 sm:text-4xl">
            {comercio.nombre}
          </p>
          <Badge tono={TONO_ESTADO_COMERCIO[comercio.estado]} conPunto>
            {ESTADOS_COMERCIO[comercio.estado]}
          </Badge>
        </div>
        <div className="mt-6">
          <NavegacionPanel />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 pt-8 pb-28 sm:px-8 sm:pt-10 print:p-0">
        {children}
      </div>
    </CascaronPlataforma>
  );
}
