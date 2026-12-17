import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { MarcoDeMiLocal, METADATOS_DE_MI_LOCAL, VISTA_DE_MI_LOCAL } from "@/components/comerciante/marco-del-local";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = METADATOS_DE_MI_LOCAL;
export const viewport: Viewport = VISTA_DE_MI_LOCAL;

// Todo el panel depende de quién mira: nada de acá se arma al compilar.
export const dynamic = "force-dynamic";

/**
 * La gestión de «Mi local»: el inicio, los cupones, el historial de canjes,
 * la regla y el cartel del QR, y la ficha. Con el mismo marco que el
 * mostrador (`MarcoDeMiLocal`): es la misma app.
 *
 * Verifica acá —y cada página lo vuelve a pedir, con la misma consulta gracias
 * a `cache`— que quien entra sea COMERCIANTE y tenga un comercio. El
 * middleware ya filtró por el rol del token; esto lo confirma contra la base,
 * que es la que manda.
 */
export default async function LayoutDelPanel({ children }: { children: ReactNode }) {
  const { comercio } = await contextoDelPanel();
  return <MarcoDeMiLocal comercio={comercio}>{children}</MarcoDeMiLocal>;
}
