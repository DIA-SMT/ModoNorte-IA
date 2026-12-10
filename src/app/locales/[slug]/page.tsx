import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { GrillaBeneficios } from "@/components/plataforma/grilla-beneficios";
import {
  AvisoDePlataforma,
  CascaronPlataforma,
} from "@/components/plataforma/marco";
import { ImagenSubida, Medallon } from "@/components/plataforma/medallon";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import {
  IconoFlechaIzquierda,
  IconoInstagram,
  IconoReloj,
  IconoTelefono,
  IconoUbicacion,
  IconoWeb,
  IconoWhatsapp,
  type ComponenteIcono,
} from "@/components/ui/iconos";
import { obtenerComercioPublico } from "@/lib/consultas-publicas";
import {
  enlaceInstagram,
  enlaceSitioWeb,
  enlaceTelefono,
} from "@/lib/contacto";
import { RUBROS, ubicacionDeLocal } from "@/lib/etiquetas";
import { urlPublica } from "@/lib/media";
import { obtenerSesion } from "@/lib/session";
import {
  formatearWhatsapp,
  linkWhatsapp,
  mensajeConsultaComercio,
} from "@/lib/whatsapp";

// Depende de la base, de la sesión y de la hora: nunca se arma al compilar.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const comercio = await obtenerComercioPublico(slug);
  if (!comercio) return { title: "Local no encontrado" };

  return {
    title: comercio.nombre,
    description: comercio.descripcion,
    // Un local de ejemplo no tiene por qué salir en un buscador.
    ...(comercio.esEjemplo ? { robots: { index: false, follow: false } } : {}),
  };
}

/** Una línea de la ficha: ícono, rótulo para lectores de pantalla y el dato. */
function Renglon({
  icono: Icono,
  rotulo,
  children,
}: {
  icono: ComponenteIcono;
  rotulo: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <Icono className="mt-0.5 size-5 shrink-0 text-municipal-500" />
      <span className="min-w-0 break-words">
        <span className="sr-only">{rotulo}: </span>
        {children}
      </span>
    </li>
  );
}

const ENLACE_EXTERNO =
  "font-medium text-municipal-600 underline decoration-municipal-600/30 underline-offset-4 transition-colors duration-300 hover:text-municipal-700 hover:decoration-municipal-700";

export default async function PaginaDelLocal({ params }: Props) {
  const { slug } = await params;

  const [comercio, sesion] = await Promise.all([
    obtenerComercioPublico(slug),
    obtenerSesion(),
  ]);
  // No existe, o existe y no está aprobado: desde afuera es lo mismo.
  if (!comercio) notFound();

  const ahora = new Date();
  const ruta = `/locales/${comercio.slug}`;

  // Sólo los contactos que existen y pasan su validación. El WhatsApp se
  // guarda ya normalizado; igual se exige que sean sólo dígitos antes de
  // armar el enlace.
  const whatsapp =
    comercio.whatsapp && /^\d{8,15}$/.test(comercio.whatsapp)
      ? comercio.whatsapp
      : null;
  const telefono = enlaceTelefono(comercio.telefono);
  const instagram = enlaceInstagram(comercio.instagram);
  const sitioWeb = enlaceSitioWeb(comercio.sitioWeb);
  const hayContacto = Boolean(
    whatsapp || comercio.telefono?.trim() || instagram || sitioWeb,
  );

  const hayPortada = urlPublica(comercio.imagenPortada) !== null;

  return (
    <CascaronPlataforma
      seccion="locales"
      sesion={<SesionEnBarra sesion={sesion} volverA={ruta} />}
    >
      <div className="mx-auto max-w-7xl px-5 pt-8 pb-28 sm:px-8 sm:pt-12">
        <Link
          href="/locales"
          className="inline-flex items-center gap-2 rounded-full text-sm font-medium text-slate-600 transition-colors duration-300 hover:text-tinta-900"
        >
          <IconoFlechaIzquierda className="size-4" />
          Todos los locales
        </Link>

        {comercio.esEjemplo && (
          <div className="mt-6">
            <AvisoDePlataforma aviso="ejemplos" />
          </div>
        )}

        <div style={{ animation: "entrar 0.9s var(--ease-salida) both" }}>
          {/* La portada. Sin imagen, la trama del pie sobre tinta: sobria y
              del mismo sitio, sin inventar una foto que el local no subió. */}
          <div
            className={
              hayPortada
                ? "relative mt-8 aspect-[16/9] overflow-hidden rounded-3xl bg-tinta-950 sm:aspect-[3/1]"
                : "trama-deco relative mt-8 h-32 overflow-hidden rounded-3xl bg-tinta-950 sm:h-44"
            }
          >
            <ImagenSubida
              ruta={comercio.imagenPortada}
              alt=""
              sizes="(min-width: 1280px) 1216px, 100vw"
              prioridad
            />
          </div>

          <header className="relative -mt-12 px-5 sm:-mt-14 sm:px-10">
            <Medallon
              nombre={comercio.nombre}
              rubro={comercio.rubro}
              logo={comercio.logo}
              tamanio="lg"
              className="ring-4 ring-papel-50"
            />
            <p className="volanta mt-6 text-municipal-600">
              {RUBROS[comercio.rubro]}
            </p>
            <h1 className="titulo mt-4 text-4xl text-tinta-900 sm:text-5xl lg:text-6xl">
              {comercio.nombre}
            </h1>
          </header>

          <div className="mt-10 grid gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-start lg:gap-8">
            <p className="max-w-2xl px-5 text-lg leading-relaxed whitespace-pre-line text-slate-600 sm:px-10">
              {comercio.descripcion}
            </p>

            <aside
              aria-label="Datos del local"
              className="rounded-3xl border border-tinta-900/10 bg-white p-7"
            >
              <h2 className="volanta text-slate-500">Dónde y cuándo</h2>
              <ul className="mt-5 space-y-3 text-[0.95rem] text-slate-600">
                <Renglon icono={IconoUbicacion} rotulo="Ubicación">
                  {ubicacionDeLocal(comercio.planta, comercio.numeroLocal)}
                </Renglon>
                {comercio.horarios && (
                  <Renglon icono={IconoReloj} rotulo="Horarios">
                    {comercio.horarios}
                  </Renglon>
                )}
              </ul>

              {hayContacto && (
                <>
                  <h2 className="volanta mt-8 text-slate-500">Contacto</h2>
                  <ul className="mt-5 space-y-3 text-[0.95rem] text-slate-600">
                    {whatsapp && (
                      <Renglon icono={IconoWhatsapp} rotulo="WhatsApp">
                        <a
                          href={linkWhatsapp(
                            whatsapp,
                            mensajeConsultaComercio(comercio.nombre),
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={ENLACE_EXTERNO}
                        >
                          {formatearWhatsapp(whatsapp)}
                        </a>
                      </Renglon>
                    )}
                    {comercio.telefono?.trim() && (
                      <Renglon icono={IconoTelefono} rotulo="Teléfono">
                        {telefono ? (
                          <a href={telefono.href} className={ENLACE_EXTERNO}>
                            {telefono.texto}
                          </a>
                        ) : (
                          comercio.telefono.trim()
                        )}
                      </Renglon>
                    )}
                    {instagram && (
                      <Renglon icono={IconoInstagram} rotulo="Instagram">
                        <a
                          href={instagram.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={ENLACE_EXTERNO}
                        >
                          {instagram.texto}
                        </a>
                      </Renglon>
                    )}
                    {sitioWeb && (
                      <Renglon icono={IconoWeb} rotulo="Sitio web">
                        <a
                          href={sitioWeb.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={ENLACE_EXTERNO}
                        >
                          {sitioWeb.texto}
                        </a>
                      </Renglon>
                    )}
                  </ul>
                </>
              )}
            </aside>
          </div>
        </div>

        <section aria-labelledby="titulo-beneficios" className="mt-20">
          <h2 id="titulo-beneficios" className="titulo text-4xl text-tinta-900">
            Beneficios de este local
          </h2>
          <div className="mt-8">
            {comercio.cupones.length > 0 ? (
              <GrillaBeneficios cupones={comercio.cupones} ahora={ahora} />
            ) : (
              <p className="rounded-3xl border border-dashed border-tinta-900/20 px-6 py-12 text-center leading-relaxed text-slate-600">
                Este local no tiene beneficios vigentes por ahora.{" "}
                <Link href="/beneficios" className={ENLACE_EXTERNO}>
                  Ver los de todo el Mercado
                </Link>
              </p>
            )}
          </div>
        </section>
      </div>
    </CascaronPlataforma>
  );
}
