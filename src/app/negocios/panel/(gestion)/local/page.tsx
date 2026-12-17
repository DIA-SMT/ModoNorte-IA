import type { Metadata } from "next";
import Link from "next/link";

import { FormularioFicha } from "@/components/comerciante/formulario-ficha";
import { EncabezadoDePantalla } from "@/components/tucus/billetera";
import { Alerta } from "@/components/ui/alerta";
import { urlPublica } from "@/lib/media";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = { title: "Ficha del local" };

export default async function MiLocal() {
  const { comercio } = await contextoDelPanel();

  return (
    <>
    <EncabezadoDePantalla titulo="Ficha del local" volverA="/negocios/panel" />
    <div className="max-w-4xl space-y-5 px-5 lg:px-0">
      <div className="px-1">
        <p className="text-sm leading-relaxed text-slate-600">
          La ficha que ven los vecinos y los datos para la revisión municipal.
          {comercio.estado === "APROBADO" && (
            <>
              {" "}
              Lo que guardes se publica en el acto en{" "}
              <Link
                href={`/locales/${comercio.slug}`}
                className="font-semibold text-[#145ACB]"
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
            Inicio
          </Link>
          : guardar la ficha no la reenvía sola.
        </Alerta>
      )}

      <div className="rounded-[22px] bg-white p-5 sm:p-7">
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

      <p className="px-1 text-sm leading-relaxed text-slate-500">
        La dirección de la página de tu local no cambia aunque cambies el
        nombre, así los enlaces que ya compartiste siguen andando.
      </p>
    </div>
    </>
  );
}
