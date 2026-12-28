import type { Metadata } from "next";
import Link from "next/link";

import { FormularioFicha } from "@/components/comerciante/formulario-ficha";
import { EncabezadoDePantalla } from "@/components/tucus/billetera";
import { AvisosDeCambios } from "@/components/comerciante/avisos-de-cambios";
import { Alerta } from "@/components/ui/alerta";
import { identidadDeCidituc } from "@/lib/cidituc-vecino";
import { urlPublica } from "@/lib/media";
import { hayModelo } from "@/lib/migue/servidor";
import { contextoDelPanel } from "@/lib/panel";
import { cambiosEsperando, cambiosNoPublicados } from "@/lib/revision-datos";
import { conCambios, seRevisanLosCambios } from "@/lib/revision-reglas";

export const metadata: Metadata = { title: "Ficha del local" };

export default async function MiLocal() {
  const { sesion, comercio: publicado } = await contextoDelPanel();
  const seRevisa = seRevisanLosCambios(publicado.estado);

  const [esperando, noPublicados, identidad] = await Promise.all([
    cambiosEsperando(publicado.id),
    seRevisa ? cambiosNoPublicados(publicado.id, new Date()) : [],
    identidadDeCidituc(sesion.id),
  ]);

  // El formulario muestra lo último que mandó, no lo publicado: si no, quien
  // vuelve a entrar creería que se perdió, y al guardar lo pisaría.
  const comercio = conCambios(publicado, esperando);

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
              Los cambios se revisan antes de aparecer en{" "}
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

      {seRevisa && (
        <AvisosDeCambios
          esperando={esperando.map((cambio) => cambio.seccion)}
          noPublicados={noPublicados}
        />
      )}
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
          conAyudaDeIA={hayModelo()}
          dniDelResponsable={identidad?.dni ?? null}
          seRevisa={seRevisa}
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
