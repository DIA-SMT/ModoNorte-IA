import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NavegacionAdmin } from "@/components/admin/navegacion-admin";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { adminActual } from "@/lib/admin-datos";
import { prisma } from "@/lib/db";
import { contarPostulacionesPendientes } from "@/lib/postulaciones-datos";
import { contarCambiosEsperando } from "@/lib/revision-datos";

export const metadata: Metadata = {
  title: {
    default: "Administración",
    template: "%s · Administración de MODO NORTE+",
  },
  // Ni se indexa ni se siguen sus enlaces: acá hay datos de personas.
  robots: { index: false, follow: false },
};

// Todo depende de quién mira y de cómo está la base en este instante.
export const dynamic = "force-dynamic";

/**
 * El marco del panel municipal.
 *
 * Verifica acá —y cada página lo vuelve a pedir, ver `adminActual`— que quien
 * entra sea ADMIN **según la base**. El middleware ya filtró por el rol del
 * token; esto lo confirma contra la tabla, que es la que manda: una cuenta a
 * la que se le sacó el rol hace un minuto todavía trae un token que dice
 * ADMIN.
 *
 * La cabecera y las pestañas no salen al imprimir: lo que se imprime de acá es
 * el cartel del QR o un listado, no la herramienta.
 */
export default async function LayoutDeAdmin({
  children,
}: {
  children: ReactNode;
}) {
  const sesion = await adminActual();
  const [pendientes, cambios, postulaciones] = await Promise.all([
    prisma.comercio.count({ where: { estado: "PENDIENTE" } }),
    contarCambiosEsperando(sesion),
    contarPostulacionesPendientes(sesion),
  ]);

  return (
    <CascaronPlataforma
      seccion={null}
      soloContenidoAlImprimir
      sesion={<SesionEnBarra sesion={sesion} volverA="/admin" />}
    >
      <div className="mx-auto max-w-7xl px-5 pt-8 sm:px-8 sm:pt-12 print:hidden">
        <p className="volanta text-municipal-600">
          Municipalidad · Acceso restringido
        </p>
        <p className="titulo mt-4 text-3xl text-tinta-900 sm:text-4xl">
          Administración de MODO NORTE+
        </p>
        <div className="mt-6">
          <NavegacionAdmin
            postulaciones={postulaciones}
            pendientes={pendientes}
            cambios={cambios}
          />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 pt-8 pb-28 sm:px-8 sm:pt-10 print:max-w-none print:p-0">
        {children}
      </div>
    </CascaronPlataforma>
  );
}
