import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AlTope } from "@/components/canje/al-tope";
import { FormularioPostulacion } from "@/components/comerciante/formulario-postulacion";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Alerta } from "@/components/ui/alerta";
import { BotonLink } from "@/components/ui/boton";
import { hayIngresoCidituc } from "@/lib/cidituc";
import {
  destinoSegunRol,
  RUTA_ALTA_COMERCIO,
  RUTA_POSTULACION,
} from "@/lib/destinos";
import { primero } from "@/lib/filtros-publicos";
import { obtenerSesion } from "@/lib/session";

export const metadata: Metadata = {
  title: "Postulá tu local",
  description:
    "Postulá tu local para estar en el directorio del Mercado del Norte. La Municipalidad revisa cada postulación.",
};

// Lee la sesión en cada visita.
export const dynamic = "force-dynamic";

const PASOS = [
  {
    titulo: "Te postulás",
    texto: "Qué local es, quién responde y un WhatsApp. Lleva unos minutos.",
  },
  {
    titulo: "La Municipalidad revisa",
    texto: "Te contesta al WhatsApp que dejaste.",
  },
  {
    titulo: "Entrás a tu panel",
    texto:
      "Si se acepta, tu local aparece en el directorio y recibís una clave temporal para sumar el logo, las fotos y tus beneficios.",
  },
];

/**
 * La puerta para sumar un local, para quien todavía no tiene cuenta.
 *
 * Es el enlace que está en todos lados —el directorio, «Negocios», el cartel
 * con el QR—, y por eso decide acá a dónde va cada quien: con cuenta, al alta;
 * con CiDiTuc habilitado, también, porque ahí la identidad la da CiDiTuc.
 */
export default async function PostularUnLocal({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [sesion, parametros] = await Promise.all([
    obtenerSesion(),
    searchParams,
  ]);

  if (sesion?.rol === "COMERCIANTE") redirect(destinoSegunRol("COMERCIANTE"));
  const esAdmin = sesion?.rol === "ADMIN";
  if (!esAdmin && (sesion || hayIngresoCidituc())) redirect(RUTA_ALTA_COMERCIO);

  const enviada = primero(parametros.enviada) === "si";

  return (
    <CascaronPlataforma
      seccion="negocios"
      sesion={<SesionEnBarra sesion={sesion} volverA={RUTA_POSTULACION} />}
    >
      <div className="mx-auto max-w-7xl px-5 pt-10 pb-28 sm:px-8 sm:pt-16">
        <p className="volanta text-municipal-600">
          MODO NORTE+ Negocios · Postulación
        </p>

        {enviada ? (
          <div className="max-w-2xl">
            <AlTope clave="enviada" />
            <h1 className="titulo mt-5 text-4xl text-tinta-900 sm:text-6xl">
              Recibimos tu postulación
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-600">
              La Municipalidad la va a revisar y te va a contestar al WhatsApp
              que dejaste. No hace falta que la mandes de nuevo.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <BotonLink href="/locales">Ver los locales</BotonLink>
              {esAdmin && (
                <BotonLink href="/admin/postulaciones" variante="contorno">
                  Ir a Postulaciones
                </BotonLink>
              )}
            </div>
          </div>
        ) : (
          <>
            <h1 className="titulo mt-5 text-4xl text-tinta-900 sm:text-6xl">
              Postulá tu local
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
              Para quienes ya tienen un puesto en el Mercado del Norte y para
              quienes quieren tenerlo. No hace falta tener una cuenta.
            </p>

            {esAdmin && (
              <Alerta tipo="info" className="mt-8 max-w-2xl">
                Estás en una cuenta de administración: usalo para cargar la
                postulación de alguien que te la dio en persona o por teléfono.
              </Alerta>
            )}

            <div className="mt-12 grid gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:items-start lg:gap-10">
              <div className="relative min-w-0 rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-9">
                <FormularioPostulacion />
              </div>

              <aside
                aria-labelledby="titulo-pasos"
                className="rounded-3xl border border-tinta-900/10 bg-white p-7 lg:sticky lg:top-28"
              >
                <h2 id="titulo-pasos" className="volanta text-slate-500">
                  Cómo sigue
                </h2>
                <ol className="mt-6 space-y-6">
                  {PASOS.map((paso, i) => (
                    <li key={paso.titulo} className="flex gap-4">
                      <span
                        aria-hidden="true"
                        className="titulo grid size-9 shrink-0 place-items-center rounded-full bg-acento-400 text-base text-tinta-950"
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-tinta-900">
                          {paso.titulo}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">
                          {paso.texto}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
                {!esAdmin && (
                  <p className="mt-7 border-t border-dashed border-tinta-900/15 pt-5 text-sm leading-relaxed text-slate-600">
                    ¿Ya tenés tu cuenta?{" "}
                    <Link
                      href="/negocios/panel"
                      prefetch={false}
                      className="font-medium text-municipal-600 underline decoration-municipal-600/30 underline-offset-4 hover:text-municipal-700"
                    >
                      Entrá a tu panel
                    </Link>
                  </p>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
    </CascaronPlataforma>
  );
}
