import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { MarcoDeMiLocal, METADATOS_DE_MI_LOCAL, VISTA_DE_MI_LOCAL } from "@/components/comerciante/marco-del-local";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = METADATOS_DE_MI_LOCAL;
export const viewport: Viewport = VISTA_DE_MI_LOCAL;

export const dynamic = "force-dynamic";

/**
 * El mostrador de «Mi local»: la caja de Tucus, «Canjear» y el QR de la caja.
 * Se usa de pie, con un vecino enfrente, casi siempre desde el celular: lo
 * que hay que ver —a quién se le carga, el teclado y el botón de confirmar—
 * entra sin deslizar.
 *
 * Vive en su propio grupo de rutas, `(mostrador)`, y el resto del panel en
 * `(gestion)` (los paréntesis no cambian ninguna URL), pero los dos usan el
 * mismo marco, `MarcoDeMiLocal`: para el comerciante es una sola app.
 *
 * Igual que el otro marco, confirma contra la base que quien entra sea
 * COMERCIANTE y tenga un comercio.
 */
export default async function LayoutDelMostrador({ children }: { children: ReactNode }) {
  const { comercio } = await contextoDelPanel();
  return <MarcoDeMiLocal comercio={comercio}>{children}</MarcoDeMiLocal>;
}
