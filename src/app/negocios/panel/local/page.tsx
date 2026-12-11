import type { Metadata } from "next";
import Link from "next/link";

import { FormularioFicha } from "@/components/comerciante/formulario-ficha";
import { Alerta } from "@/components/ui/alerta";
import { urlPublica } from "@/lib/media";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = { title: "Mi local" };

export default async function MiLocal() {
  const { comercio } = await contextoDelPanel();

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="titulo text-3xl text-tinta-900 sm:text-4xl">Mi local</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
          La ficha que ven los vecinos y los datos para la revisión municipal.
          {comercio.estado === "APROBADO" && (
            <>
              {" "}
              Lo que guardes se publica en el acto en{" "}
              <Link
                href={`/locales/${comercio.slug}`}
                className="font-medium text-municipal-600 underline decoration-municipal-600/30 underline-offset-4 hover:text-municipal-700"
              >
                la página de tu local
              </Link>
              .
            </>
          )}
        </p>
      </div>

      {comercio.estado === "PENDIENTE" && (
        <Alerta tipo="advertencia">
          Tu local está en revisión: podés seguir completando la ficha, pero
          todavía no se publica.
        </Alerta>
      )}
      {comercio.estado === "RECHAZADO" && (
        <Alerta tipo="advertencia">
          El alta no fue aprobada. Corregí los datos acá y después usá «Volver
          a enviar a revisión» en el{" "}
          <Link href="/negocios/panel" className="font-semibold underline">
            Resumen
          </Link>
          : guardar la ficha no la reenvía sola.
        </Alerta>
      )}

      <div className="rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-9">
        <FormularioFicha
          valores={{
            nombre: comercio.nombre,
            rubro: comercio.rubro,
            descripcion: comercio.descripcion,
            planta: comercio.planta,
            numeroLocal: comercio.numeroLocal,
            horarios: comercio.horarios,
            whatsapp: comercio.whatsapp,
            telefono: comercio.telefono,
            instagram: comercio.instagram,
            sitioWeb: comercio.sitioWeb,
            responsable: comercio.responsable,
            cuit: comercio.cuit,
            logoUrl: urlPublica(comercio.logo),
            portadaUrl: urlPublica(comercio.imagenPortada),
          }}
        />
      </div>

      <p className="text-sm leading-relaxed text-slate-500">
        La dirección de la página de tu local no cambia aunque cambies el
        nombre, así los enlaces que ya compartiste siguen andando.
      </p>
    </div>
  );
}
