import type { Metadata } from "next";
import Link from "next/link";

import { bajarCambioDeMigue } from "@/actions/revisiones";
import { AccionConMotivo } from "@/components/admin/acciones";
import { CambioDeFicha } from "@/components/admin/cambio-de-ficha";
import { EncabezadoDePagina, ENLACE } from "@/components/admin/piezas";
import { AlTope } from "@/components/canje/al-tope";
import { Alerta } from "@/components/ui/alerta";
import { adminActual } from "@/lib/admin-datos";
import { primero } from "@/lib/filtros-publicos";
import { listarPublicadosPorMigue } from "@/lib/revision-datos";
import { DIAS_POR_PERSONA } from "@/lib/revision-reglas";

export const metadata: Metadata = { title: "Publicados por Migue" };

/**
 * Lo que publicó Migue sin que lo mirara nadie, para poder controlarlo. Lo que
 * no corresponda se baja: vuelve lo anterior.
 */
export default async function PublicadosPorMigue({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);
  const ahora = new Date();
  const cambios = await listarPublicadosPorMigue(admin);
  const clave = primero(parametros.aviso) ?? "";

  return (
    <div className="space-y-6">
      <EncabezadoDePagina
        titulo="Publicados por Migue"
        bajada={`Los últimos cambios que publicó Migue solo. Si alguno no va, bajalo: vuelve lo que estaba antes, y por ${DIAS_POR_PERSONA} días a ese local lo revisa sólo una persona.`}
        accion={
          <Link href="/admin/revisiones" className={ENLACE}>
            Volver a Revisiones
          </Link>
        }
      />

      {clave === "bajado" && (
        <>
          <AlTope clave={clave} />
          <Alerta tipo="exito">
            Listo: volvió lo que estaba antes. El comerciante ve el motivo en su
            panel.
          </Alerta>
        </>
      )}

      {cambios.length === 0 ? (
        <section className="rounded-3xl border border-tinta-900/10 bg-white p-6 sm:p-8">
          <h2 className="titulo text-2xl text-tinta-900">
            Migue todavía no publicó nada
          </h2>
        </section>
      ) : (
        cambios.map((cambio) => (
          <CambioDeFicha
            key={cambio.id}
            cambio={cambio}
            rotulos={{ antes: "Antes", nuevo: "Lo que publicó" }}
            ahora={ahora}
            nota={
              cambio.opinionDeMigue?.motivo ? (
                <p className="text-sm text-slate-700">
                  <strong className="font-semibold">Lo que vio Migue:</strong>{" "}
                  {cambio.opinionDeMigue.motivo}
                </p>
              ) : undefined
            }
          >
            {cambio.vigente ? (
              <AccionConMotivo
                accion={bajarCambioDeMigue}
                campos={{ id: cambio.id }}
                etiqueta="¿Por qué se baja?"
                ayuda={`Lo lee quien atiende «${cambio.comercio.nombre}» en su panel.`}
                textoDeEnvio="Bajar del sitio"
              >
                Bajar del sitio
              </AccionConMotivo>
            ) : (
              <p className="text-sm text-slate-500">
                Ya no se ve: después se publicó otra cosa o el comerciante lo
                quitó.
              </p>
            )}
          </CambioDeFicha>
        ))
      )}
    </div>
  );
}
