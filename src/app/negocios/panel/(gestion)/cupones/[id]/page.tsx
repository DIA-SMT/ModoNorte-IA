import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AccionesDelCupon,
  type AccionDeCupon,
} from "@/components/comerciante/acciones-cupon";
import { FormularioCupon } from "@/components/comerciante/formulario-cupon";
import { visibilidadDelCupon } from "@/components/comerciante/visibilidad";
import { Alerta } from "@/components/ui/alerta";
import { EncabezadoDePantalla, Tarjeta } from "@/components/tucus/billetera";
import { Badge } from "@/components/ui/badge";
import {
  camposBloqueados,
  motivoDeBloqueo,
  puedeBorrarse,
  puedeEditarse,
  transicionDeComerciante,
} from "@/lib/cupones-reglas";
import { ESTADOS_CUPON, TONO_ESTADO_CUPON } from "@/lib/etiquetas";
import { aFechaHoraLocal } from "@/lib/fechas";
import { migueEstaConectado } from "@/lib/migue-ia";
import { primero } from "@/lib/filtros-publicos";
import {
  contarCodigosVigentes,
  contextoDelPanel,
  obtenerCuponDelComercio,
  type CuponDelPanel,
} from "@/lib/panel";
import type { EstadoComercio } from "@prisma/client";

export const metadata: Metadata = { title: "Cupón" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Los cambios de estado que se ofrecen para este cupón.
 *
 * Qué botón corresponde a cada estado es cosa de la pantalla; si el cambio
 * está permitido lo decide `transicionDeComerciante`, la misma regla que
 * aplica la acción. Cuando «Publicar» o «Reanudar» no se pueden —el local no
 * está aprobado—, el botón se muestra apagado con el motivo.
 */
function accionesPara(
  cupon: CuponDelPanel,
  estadoDelComercio: EstadoComercio,
): AccionDeCupon[] {
  const acciones: AccionDeCupon[] = [];

  const impedimentoDe = (destino: AccionDeCupon["destino"]) => {
    const veredicto = transicionDeComerciante(cupon, destino, estadoDelComercio);
    return veredicto.ok ? undefined : veredicto.motivo;
  };

  // Con la pausa municipal sólo queda finalizar; el motivo va en un cartel
  // aparte, no al lado de un botón apagado.
  if (!cupon.pausadoPorAdmin) {
    if (cupon.estado === "BORRADOR") {
      acciones.push({
        destino: "PUBLICADO",
        texto: "Publicar",
        variante: "primario",
        impedimento: impedimentoDe("PUBLICADO"),
      });
    }
    if (cupon.estado === "PAUSADO") {
      acciones.push({
        destino: "PUBLICADO",
        texto: "Reanudar",
        variante: "primario",
        impedimento: impedimentoDe("PUBLICADO"),
      });
    }
    if (cupon.estado === "PUBLICADO") {
      acciones.push({
        destino: "PAUSADO",
        texto: "Pausar",
        variante: "contorno",
      });
    }
  }

  // Un borrador sin historia se borra; «finalizar» es para lo que estuvo a la
  // vista. (La acción igual admite finalizar un borrador.)
  if (cupon.estado === "PUBLICADO" || cupon.estado === "PAUSADO") {
    acciones.push({
      destino: "FINALIZADO",
      texto: "Finalizar",
      variante: "peligro",
      confirmacion:
        "¿Finalizar este cupón? Deja de verse y no se puede volver a activar.",
    });
  }

  return acciones;
}

export default async function PaginaDelCupon({ params, searchParams }: Props) {
  const [{ comercio }, { id }, parametros] = await Promise.all([
    contextoDelPanel(),
    params,
    searchParams,
  ]);

  // Con el `comercioId` de la sesión: el cupón de otro local no aparece.
  const cupon = await obtenerCuponDelComercio(comercio.id, id);
  if (!cupon) notFound();

  const ahora = new Date();
  const bloqueo = {
    canjesRealizados: cupon.canjesRealizados,
    codigosVigentes: await contarCodigosVigentes(comercio.id, cupon.id, ahora),
  };
  const visibilidad = visibilidadDelCupon(cupon, comercio.estado, ahora);
  const editable = puedeEditarse(cupon);
  const borrable = puedeBorrarse({
    canjesRealizados: cupon.canjesRealizados,
    codigosEmitidos: cupon._count.canjes,
  });
  // Los de Tucus no tienen página en el sitio: viven en la billetera.
  const tienePaginaPublica =
    cupon.tucusPorCanje === null &&
    comercio.estado === "APROBADO" &&
    (cupon.estado === "PUBLICADO" || cupon.estado === "PAUSADO");

  return (
    <>
    <EncabezadoDePantalla titulo="Cupón" volverA="/negocios/panel/cupones" />
    <div className="space-y-5 px-5 lg:px-0">
      <div className="px-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tono={TONO_ESTADO_CUPON[cupon.estado]} conPunto>
            {ESTADOS_CUPON[cupon.estado]}
          </Badge>
          {cupon.pausadoPorAdmin && (
            <Badge tono="rojo">Pausado por la Municipalidad</Badge>
          )}
        </div>
        <h1 className="mt-3 text-2xl leading-tight font-bold break-words text-[#102641] lg:text-3xl">
          {cupon.titulo}
        </h1>
      </div>

      {/* El aviso queda en la URL: al publicarlo dejaría de ser cierto. */}
      {primero(parametros.aviso) === "creado" && cupon.estado === "BORRADOR" && (
        <Alerta tipo="exito" titulo="Guardamos el borrador">
          Todavía no lo ve nadie. Revisalo y, cuando esté listo, publicalo.
        </Alerta>
      )}

      {cupon.pausadoPorAdmin && (
        <Alerta tipo="error" titulo="La Municipalidad pausó este cupón">
          <p>
            Mientras dure la pausa no se muestra, y no podés modificarlo ni
            reanudarlo. Sí podés finalizarlo.
          </p>
          {cupon.motivoPausa?.trim() && (
            <p className="mt-2">
              <span className="font-semibold">Motivo:</span>{" "}
              <span className="whitespace-pre-line">
                {cupon.motivoPausa.trim()}
              </span>
            </p>
          )}
        </Alerta>
      )}

      <Tarjeta>
        <h2 className="text-lg font-bold text-[#102641]">Publicación</h2>

        <dl className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-[1.6fr_1fr]">
          <div>
            <dt className="text-sm text-slate-500">Qué ve hoy el público</dt>
            <dd className="mt-1 leading-relaxed font-medium text-[#102641]">
              {visibilidad.largo}{" "}
              {tienePaginaPublica && (
                <Link
                  href={`/beneficios/${cupon.id}`}
                  className="font-semibold whitespace-nowrap text-[#145ACB]"
                >
                  Ver la página pública
                </Link>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500">Canjes realizados</dt>
            <dd className="mt-1 text-4xl font-bold text-[#102641] tabular-nums">
              {cupon.canjesRealizados}{" "}
              <span className="ml-1 font-sans text-base font-normal tracking-normal text-slate-500">
                {cupon.cupoTotal === null
                  ? "sin tope"
                  : `de ${cupon.cupoTotal}`}
              </span>
            </dd>
          </div>
        </dl>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <AccionesDelCupon
            cuponId={cupon.id}
            acciones={accionesPara(cupon, comercio.estado)}
            borrar={
              borrable.ok
                ? {
                    confirmacion:
                      "¿Borrar este cupón? No se puede deshacer.",
                  }
                : null
            }
          />
          {!borrable.ok && cupon.estado !== "FINALIZADO" && (
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              {borrable.motivo}
            </p>
          )}
        </div>
      </Tarjeta>

      <h2 className="px-1 pt-2 text-lg font-bold text-[#102641]">
        {editable.ok ? "Datos del cupón" : "Datos del cupón (sólo lectura)"}
      </h2>

      <FormularioCupon
        // Cuando cambia el estado o se confirma un canje, el formulario vuelve
        // a montarse: lo que se puede editar cambió.
        key={`${cupon.estado}-${cupon.pausadoPorAdmin}-${cupon.canjesRealizados}-${motivoDeBloqueo(bloqueo)}`}
        cuponId={cupon.id}
        ahoraIso={ahora.toISOString()}
        canjesRealizados={cupon.canjesRealizados}
        bloqueados={camposBloqueados(bloqueo)}
        motivoDeBloqueo={motivoDeBloqueo(bloqueo)}
        soloLectura={editable.ok ? undefined : editable.motivo}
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
          titulo: cupon.titulo,
          detalle: cupon.detalle,
          sello: cupon.sello,
          condiciones: cupon.condiciones ?? "",
          vigenteDesde: aFechaHoraLocal(cupon.vigenteDesde),
          vigenteHasta: aFechaHoraLocal(cupon.vigenteHasta),
          diasYHorarios: cupon.diasYHorarios ?? "",
          cupoTotal: cupon.cupoTotal === null ? "" : String(cupon.cupoTotal),
          limitePorUsuario: String(cupon.limitePorUsuario),
          tucusPorCanje: cupon.tucusPorCanje === null ? "" : String(cupon.tucusPorCanje),
        }}
        migueConectado={migueEstaConectado()}
      />
    </div>
    </>
  );
}
