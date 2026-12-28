import type { Metadata } from "next";
import Link from "next/link";

import {
  aprobarCambioDeFicha,
  rechazarCambioDeFicha,
} from "@/actions/revisiones";
import { AccionConMotivo, AccionDirecta } from "@/components/admin/acciones";
import { CambioDeFicha } from "@/components/admin/cambio-de-ficha";
import { EncabezadoDePagina, ENLACE } from "@/components/admin/piezas";
import { AlTope } from "@/components/canje/al-tope";
import { Alerta } from "@/components/ui/alerta";
import { adminActual } from "@/lib/admin-datos";
import { fechaLarga } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { hayModelo } from "@/lib/migue/servidor";
import { modoDeRevision, revisarLosQueFaltan } from "@/lib/revision-con-migue";
import { listarCambiosEsperando } from "@/lib/revision-datos";
import { migueLaMira, vaPorPersona } from "@/lib/revision-reglas";

export const metadata: Metadata = { title: "Revisiones" };

const AVISOS: Record<string, string> = {
  publicado: "Listo: el cambio ya se ve en la página del local.",
  "no-publicado":
    "El cambio no se publicó. El comerciante ve el motivo en su panel y puede mandarlo de nuevo.",
};

/** Qué hace Migue hoy, para que se entienda por qué algo llegó hasta acá. */
function bajadaSegunMigue(): string {
  const modo = hayModelo() ? modoDeRevision() : "apagada";
  const base =
    "Los cambios que mandan los locales ya aprobados. Hasta que decidas, los vecinos ven lo anterior.";
  if (modo === "publicar") {
    return `${base} Migue mira primero la descripción, los horarios y las fotos, y publica lo que está bien; acá queda lo que necesita una persona.`;
  }
  return modo === "marcar"
    ? `${base} Migue deja su opinión, pero no publica nada.`
    : base;
}

/** La bandeja de cambios de ficha que esperan a una persona. */
export default async function Revisiones({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);
  const ahora = new Date();
  const cambios = await listarCambiosEsperando(admin);
  await revisarLosQueFaltan(ahora);

  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Revisiones"
        bajada={bajadaSegunMigue()}
        accion={
          <Link href="/admin/revisiones/migue" className={ENLACE}>
            Publicados por Migue
          </Link>
        }
      />

      {aviso && (
        <>
          <AlTope clave={clave} />
          <Alerta tipo="exito">{aviso}</Alerta>
        </>
      )}

      {cambios.length === 0 ? (
        <section className="rounded-3xl border border-tinta-900/10 bg-white p-6 sm:p-8">
          <h2 className="titulo text-2xl text-tinta-900">
            No hay cambios para revisar
          </h2>
          <p className="mt-2 text-slate-600">
            Cuando un local cambie algo de su ficha que necesite una persona, va
            a aparecer acá.
          </p>
        </section>
      ) : (
        cambios.map((cambio) => {
          const campos = {
            id: cambio.id,
            version: cambio.enviadoEn.toISOString(),
          };
          const { nombre, porPersonaHasta } = cambio.comercio;

          return (
            <CambioDeFicha
              key={cambio.id}
              cambio={cambio}
              rotulos={{ antes: "Se ve ahora", nuevo: "Quiere poner" }}
              ahora={ahora}
              nota={
                <div className="space-y-2 text-sm text-slate-700">
                  {cambio.opinionDeMigue && (
                    <p>
                      <strong className="font-semibold">
                        {cambio.opinionDeMigue.bien
                          ? "A Migue le parece bien."
                          : "Migue pide que lo mires."}
                      </strong>{" "}
                      {cambio.opinionDeMigue.motivo}
                    </p>
                  )}
                  {!migueLaMira(cambio.seccion) && (
                    <p>Esto lo revisa siempre una persona.</p>
                  )}
                  {migueLaMira(cambio.seccion) &&
                    porPersonaHasta &&
                    vaPorPersona(porPersonaHasta, ahora) && (
                      <p>
                        A este local lo revisa sólo una persona hasta el{" "}
                        {fechaLarga(porPersonaHasta, ahora)}, porque se le bajó
                        algo que había publicado Migue.
                      </p>
                    )}
                </div>
              }
            >
              <AccionDirecta accion={aprobarCambioDeFicha} campos={campos}>
                Publicar
              </AccionDirecta>
              <AccionConMotivo
                accion={rechazarCambioDeFicha}
                campos={campos}
                etiqueta="¿Por qué no se publica?"
                ayuda={`Lo lee quien atiende «${nombre}» en su panel. Decile qué tiene que corregir.`}
                textoDeEnvio="No publicar"
              >
                No publicar
              </AccionConMotivo>
            </CambioDeFicha>
          );
        })
      )}
    </div>
  );
}
