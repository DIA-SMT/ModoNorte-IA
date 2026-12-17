import type { Metadata } from "next";

import { anularCanje } from "@/actions/canjes";
import { AlTope } from "@/components/canje/al-tope";
import { EncabezadoDePantalla, Tarjeta } from "@/components/tucus/billetera";
import { Alerta, type TipoAlerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { Paginacion } from "@/components/ui/paginacion";
import { momentoDeAnulacion } from "@/lib/canjes";
import { listarCanjesDelComercio } from "@/lib/canjes-datos";
import { ESTADOS_CANJE, TONO_ESTADO_CANJE } from "@/lib/etiquetas";
import { fechaYHora } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = { title: "Historial de canjes" };

type Parametros = Record<string, string | string[] | undefined>;

/** Lo que `anularCanje` deja en la URL. */
const AVISOS: Record<string, { tipo: TipoAlerta; texto: string }> = {
  anulado: {
    tipo: "exito",
    texto:
      "El canje quedó anulado y el cupo volvió al cupón. El vecino lo ve como anulado.",
  },
  "fuera-de-plazo": {
    tipo: "error",
    texto: "Ese canje tiene más de 24 horas y ya no se puede anular.",
  },
  "no-canjeado": {
    tipo: "error",
    texto: "Ese canje ya estaba anulado.",
  },
  "no-encontrado": {
    tipo: "error",
    texto: "No encontramos ese canje.",
  },
  ritmo: {
    tipo: "advertencia",
    texto: "Hiciste muchas operaciones seguidas. Esperá unos minutos.",
  },
  error: {
    tipo: "error",
    texto: "No pudimos completar la operación. Probá de nuevo en un momento.",
  },
};

export default async function CanjesDelPanel({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [{ comercio }, parametros] = await Promise.all([
    contextoDelPanel(),
    searchParams,
  ]);

  const ahora = new Date();
  const listado = await listarCanjesDelComercio(
    comercio.id,
    leerPagina(parametros.pagina),
    ahora,
  );

  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  return (
    <>
    <EncabezadoDePantalla titulo="Historial de canjes" volverA="/negocios/panel" />
    <div className="space-y-5 px-5 lg:px-0">
      <p className="px-1 text-sm leading-relaxed text-slate-600">
        Cada cupón que confirmaste en el mostrador. Si te equivocaste, podés anular un canje dentro de
        las 24 horas: si era con Tucus, se le devuelven al vecino.
      </p>

      {aviso && (
        <>
          {/* El aviso está arriba y el botón que lo produjo, más abajo. */}
          <AlTope clave={clave} />
          <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>
        </>
      )}

      {listado.total === 0 ? (
        <Tarjeta className="py-10 text-center">
          <p className="text-lg font-bold text-[#102641]">Todavía no confirmaste ningún canje</p>
          <p className="mt-1 text-sm text-slate-500">
            Cuando un vecino te muestre su código, confirmalo desde «Canjear» y va a aparecer acá.
          </p>
        </Tarjeta>
      ) : (
        <>
          <p className="px-1 text-sm text-slate-500">
            {listado.total === 1 ? "1 canje" : `${listado.total} canjes`}
          </p>

          <ul className="space-y-3">
            {listado.canjes.map((canje) => (
              <li
                key={canje.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[22px] bg-white p-4"
              >
                <span
                  aria-hidden="true"
                  className={`grid size-12 shrink-0 -rotate-6 place-items-center rounded-full px-1 text-center text-xs leading-none font-bold break-words text-[#102641] ${
                    canje.estado === "CANJEADO" ? "bg-[#F5D90A]" : "bg-slate-200"
                  }`}
                >
                  {canje.cupon.sello}
                </span>

                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-bold break-words text-[#102641]">
                    {canje.cupon.titulo}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {fechaYHora(canje.canjeadoEn, ahora)} ·{" "}
                    <span className="font-medium text-[#102641]">
                      {canje.vecino}
                    </span>
                  </p>
                  {canje.estado === "ANULADO" && (
                    <p className="mt-1 text-sm text-slate-500">
                      Anulado el{" "}
                      {fechaYHora(momentoDeAnulacion(canje), ahora)}
                    </p>
                  )}
                </div>

                <Badge tono={TONO_ESTADO_CANJE[canje.estado]} conPunto>
                  {ESTADOS_CANJE[canje.estado]}
                </Badge>

                {canje.anulable && (
                  <BotonConfirmar
                    accion={anularCanje}
                    campos={{
                      id: canje.id,
                      pagina: String(listado.pagina),
                    }}
                    confirmacion={`¿Anular el canje de ${canje.vecino}? El cupo vuelve al cupón y el vecino lo va a ver como anulado. No se puede deshacer.`}
                    variante="contorno"
                  >
                    Anular
                  </BotonConfirmar>
                )}
              </li>
            ))}
          </ul>

          <Paginacion
            pagina={listado.pagina}
            paginas={listado.paginas}
            ruta="/negocios/panel/canjes"
          />
        </>
      )}
    </div>
    </>
  );
}
