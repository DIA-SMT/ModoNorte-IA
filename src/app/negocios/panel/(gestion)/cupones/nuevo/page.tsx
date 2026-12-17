import type { Metadata } from "next";
import { FormularioCupon } from "@/components/comerciante/formulario-cupon";
import { EncabezadoDePantalla } from "@/components/tucus/billetera";
import { Alerta } from "@/components/ui/alerta";
import { vigenciaPorDefecto } from "@/lib/fechas";
import { migueEstaConectado } from "@/lib/migue-ia";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = { title: "Nuevo cupón" };

export default async function NuevoCupon() {
  const { comercio } = await contextoDelPanel();
  const ahora = new Date();
  const vigencia = vigenciaPorDefecto(ahora);

  return (
    <>
    <EncabezadoDePantalla titulo="Nuevo cupón" volverA="/negocios/panel/cupones" />
    <div className="space-y-5 px-5 lg:px-0">
      <p className="px-1 text-sm leading-relaxed text-slate-600">
        Se guarda como borrador: nadie lo ve hasta que lo publiques.
      </p>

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
    </>
  );
}
