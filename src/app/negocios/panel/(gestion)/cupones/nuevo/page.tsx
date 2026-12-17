import type { Metadata } from "next";
import Link from "next/link";

import { FormularioCupon } from "@/components/comerciante/formulario-cupon";
import { Alerta } from "@/components/ui/alerta";
import { IconoFlechaIzquierda } from "@/components/ui/iconos";
import { vigenciaPorDefecto } from "@/lib/fechas";
import { migueEstaConectado } from "@/lib/migue-ia";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = { title: "Nuevo cupón" };

export default async function NuevoCupon() {
  const { comercio } = await contextoDelPanel();
  const ahora = new Date();
  const vigencia = vigenciaPorDefecto(ahora);

  return (
    <div className="space-y-6">
      <Link
        href="/negocios/panel/cupones"
        className="inline-flex items-center gap-2 rounded-full text-sm font-medium text-slate-600 transition-colors duration-300 hover:text-tinta-900"
      >
        <IconoFlechaIzquierda className="size-4" />
        Todos los cupones
      </Link>

      <div>
        <h1 className="titulo text-3xl text-tinta-900 sm:text-4xl">
          Nuevo cupón
        </h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
          Se guarda como borrador: nadie lo ve hasta que lo publiques.
        </p>
      </div>

      {comercio.estado !== "APROBADO" && (
        <Alerta tipo="advertencia">
          {comercio.estado === "PENDIENTE"
            ? "Tu local está en revisión: podés dejar el cupón listo y publicarlo cuando se apruebe el alta."
            : "El alta de tu local no fue aprobada: podés dejar el cupón en borrador, pero no publicarlo."}
        </Alerta>
      )}

      <FormularioCupon
        ahoraIso={ahora.toISOString()}
        comercio={{
          slug: comercio.slug,
          nombre: comercio.nombre,
          rubro: comercio.rubro,
          planta: comercio.planta,
          numeroLocal: comercio.numeroLocal,
          horarios: comercio.horarios,
          logo: comercio.logo,
          esEjemplo: comercio.esEjemplo,
        }}
        iniciales={{
          titulo: "",
          detalle: "",
          sello: "",
          condiciones: "",
          vigenteDesde: vigencia.desde,
          vigenteHasta: vigencia.hasta,
          diasYHorarios: "",
          cupoTotal: "",
          limitePorUsuario: "1",
          tucusPorCanje: "",
        }}
        migueConectado={migueEstaConectado()}
      />
    </div>
  );
}
