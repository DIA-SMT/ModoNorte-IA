import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { entrarAlPanel } from "@/actions/comercio";
import { FormularioAlta } from "@/components/comerciante/formulario-alta";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Alerta } from "@/components/ui/alerta";
import { BotonLink } from "@/components/ui/boton";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { identidadDeCidituc } from "@/lib/cidituc-vecino";
import { prisma } from "@/lib/db";
import { destinoSegunRol, RUTA_ALTA_COMERCIO } from "@/lib/destinos";
import { hayModelo } from "@/lib/migue/servidor";
import { requerirSesion } from "@/lib/session";

export const metadata: Metadata = {
  title: "Sumá tu local",
  description:
    "Alta de un local del Mercado del Norte en MODO NORTE+. La Municipalidad revisa los datos antes de publicarlo.",
  robots: { index: false, follow: false },
};

// Lee la sesión y la base en cada visita.
export const dynamic = "force-dynamic";

const PASOS = [
  {
    titulo: "Completás los datos",
    texto: "Qué local es, dónde está y un WhatsApp. Lleva unos minutos.",
  },
  {
    titulo: "La Municipalidad revisa",
    texto:
      "Mientras tanto ya podés entrar a tu panel, sumar el logo, las fotos y los horarios, y preparar cupones en borrador.",
  },
  {
    titulo: "Publicás tus beneficios",
    texto:
      "Con el alta aprobada, tu local aparece en el directorio y tus cupones se publican cuando vos lo decidas.",
  },
];

export default async function AltaDeComercio() {
  // El middleware ya pidió sesión; esto la verifica contra la base.
  const sesion = await requerirSesion();

  const comercio =
    sesion.rol === "ADMIN"
      ? null
      : await prisma.comercio.findUnique({
          where: { usuarioId: sesion.id },
          select: { nombre: true },
        });

  // Ya tiene su local y el rol que pide el panel: no hay nada que dar de alta.
  if (comercio && sesion.rol === "COMERCIANTE") redirect("/negocios/panel");

  const identidad = await identidadDeCidituc(sesion.id);

  return (
    <CascaronPlataforma
      seccion="negocios"
      sesion={<SesionEnBarra sesion={sesion} volverA={RUTA_ALTA_COMERCIO} />}
    >
      <div className="mx-auto max-w-7xl px-5 pt-10 pb-28 sm:px-8 sm:pt-16">
        <p className="volanta text-municipal-600">
          MODO NORTE+ Negocios · Alta de un local
        </p>
        <h1 className="titulo mt-5 text-4xl text-tinta-900 sm:text-6xl">
          Sumá tu local
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
          Para los comercios del Mercado del Norte. Cargás los datos una vez,
          la Municipalidad los revisa y, con el alta aprobada, tu local aparece
          en el directorio y podés publicar tus propios beneficios.
        </p>

        {sesion.rol === "ADMIN" ? (
          <div className="mt-10 max-w-2xl space-y-5">
            <Alerta
              tipo="info"
              titulo="Las cuentas de administración no dan de alta comercios"
            >
              Esta cuenta es del personal municipal: revisa las altas, no las
              pide. Para sumar un local hay que ingresar con la cuenta de quien
              lo atiende.
            </Alerta>
            <BotonLink href={destinoSegunRol("ADMIN")} variante="contorno">
              Ir a la administración
            </BotonLink>
          </div>
        ) : comercio ? (
          /*
            Tiene comercio pero la cuenta sigue como VECINO (un alta cargada
            antes de que el alta diera el rol). El panel pide COMERCIANTE, y
            cambiar el rol exige reemitir la cookie, que una página no puede
            hacer: por eso es un botón con una acción y no una redirección.
          */
          <div className="mt-10 max-w-2xl space-y-5">
            <Alerta tipo="info" titulo="Ya pediste el alta de tu local">
              Tu cuenta ya tiene cargado «{comercio.nombre}». Desde el panel
              podés ver en qué quedó la revisión y completar la ficha.
            </Alerta>
            <form action={entrarAlPanel}>
              <BotonEnvio textoEnviando="Entrando…">Entrar a mi panel</BotonEnvio>
            </form>
          </div>
        ) : (
          <div className="mt-12 grid gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:items-start lg:gap-10">
            <div className="min-w-0 rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-9">
              <FormularioAlta
                identidad={identidad}
                conAyudaDeIA={hayModelo()}
              />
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
              <p className="mt-7 border-t border-dashed border-tinta-900/15 pt-5 text-sm leading-relaxed text-slate-600">
                Los precios, las ofertas y las decisiones comerciales siguen
                siendo tuyos.{" "}
                <Link
                  href="/negocios"
                  className="font-medium text-municipal-600 underline decoration-municipal-600/30 underline-offset-4 hover:text-municipal-700"
                >
                  Qué es MODO NORTE+ Negocios
                </Link>
              </p>
            </aside>
          </div>
        )}
      </div>
    </CascaronPlataforma>
  );
}
