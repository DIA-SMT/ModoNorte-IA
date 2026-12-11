import type { Metadata } from "next";

import { anularCanje } from "@/actions/canjes";
import { AlTope } from "@/components/canje/al-tope";
import { Alerta, type TipoAlerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { BotonLink } from "@/components/ui/boton";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoQr } from "@/components/ui/iconos";
import { Paginacion } from "@/components/ui/paginacion";
import { momentoDeAnulacion } from "@/lib/canjes";
import { listarCanjesDelComercio } from "@/lib/canjes-datos";
import { ESTADOS_CANJE, TONO_ESTADO_CANJE } from "@/lib/etiquetas";
import { fechaYHora } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";
import { contextoDelPanel } from "@/lib/panel";

export const metadata: Metadata = { title: "Canjes" };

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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="titulo text-3xl text-tinta-900 sm:text-4xl">Canjes</h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
            Cada cupón que confirmaste en el mostrador. Si te equivocaste,
            podés anular un canje dentro de las 24 horas.
          </p>
        </div>
        {comercio.estado === "APROBADO" && (
          <BotonLink href="/negocios/panel/canjear">
            <IconoQr className="size-4" />
            Canjear
          </BotonLink>
        )}
      </div>

      {aviso && (
        <>
          {/* El aviso está arriba y el botón que lo produjo, más abajo. */}
          <AlTope clave={clave} />
          <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>
        </>
      )}

      {listado.total === 0 ? (
        <EstadoVacio
          icono={IconoQr}
          titulo="Todavía no confirmaste ningún canje"
          descripcion="Cuando un vecino te muestre su código, confirmalo desde «Canjear» y va a aparecer acá."
        />
      ) : (
        <>
          <p className="text-sm text-slate-500">
            {listado.total === 1 ? "1 canje" : `${listado.total} canjes`}
          </p>

          <ul className="space-y-3">
            {listado.canjes.map((canje) => (
              <li
                key={canje.id}
                className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-3xl border border-tinta-900/10 bg-white p-5"
              >
                <span
                  aria-hidden="true"
                  className={`titulo grid size-12 shrink-0 -rotate-6 place-items-center rounded-full px-1 text-center text-xs leading-none break-words text-tinta-950 ${
                    canje.estado === "CANJEADO" ? "bg-acento-400" : "bg-slate-200"
                  }`}
                >
                  {canje.cupon.sello}
                </span>

                <div className="min-w-0 flex-1 basis-56">
                  <p className="titulo text-lg break-words text-tinta-900">
                    {canje.cupon.titulo}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {fechaYHora(canje.canjeadoEn, ahora)} ·{" "}
                    <span className="font-medium text-tinta-900">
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
  );
}
