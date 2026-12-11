import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FormularioClave } from "@/components/cuenta/formulario-clave";
import { CascaronPlataforma } from "@/components/plataforma/marco";
import { SesionEnBarra } from "@/components/plataforma/sesion-en-barra";
import { Alerta } from "@/components/ui/alerta";
import { BotonLink } from "@/components/ui/boton";
import {
  destinoSegunRol,
  esRutaInternaSegura,
  RUTA_CAMBIO_DE_CLAVE,
  RUTA_SESION_VENCIDA,
} from "@/lib/destinos";
import { primero } from "@/lib/filtros-publicos";
import { leerSesion } from "@/lib/session";

export const metadata: Metadata = {
  title: "Mi contraseña",
  description: "Cambio de la contraseña de tu cuenta de MODO NORTE+.",
  robots: { index: false, follow: false },
};

// Lee la sesión en cada visita. Y por ser dinámica Next la sirve con
// `Cache-Control: no-store`: una pantalla de contraseñas no se guarda.
export const dynamic = "force-dynamic";

type Parametros = Record<string, string | string[] | undefined>;

/**
 * El cambio de contraseña, para cualquier cuenta que tenga una.
 *
 * Es la **única** página que lee la sesión con `leerSesion` en vez de
 * `obtenerSesion`/`requerirSesion`, y tiene que ser así: es a donde aquéllas
 * mandan a quien tiene una clave temporal. Si esta página las usara, se
 * mandaría a sí misma.
 *
 * Con clave temporal no ofrece nada más que cambiarla o salir: no hay enlaces
 * a otras partes de la plataforma, porque todas devolverían acá.
 */
export default async function CambioDeClave({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [sesion, parametros] = await Promise.all([leerSesion(), searchParams]);
  // El middleware ya pidió un token; si la base dice que no hay sesión, es
  // una sesión revocada o una cuenta borrada.
  if (!sesion) redirect(RUTA_SESION_VENCIDA);

  // Sólo rutas internas; la acción lo valida de nuevo, que es lo que cuenta.
  const volverA = primero(parametros.volverA);
  const destino = esRutaInternaSegura(volverA) ? volverA : "";

  const recienCambiada =
    primero(parametros.aviso) === "cambiada" && !sesion.claveTemporal;

  return (
    <CascaronPlataforma
      seccion={null}
      sesion={<SesionEnBarra sesion={sesion} volverA={RUTA_CAMBIO_DE_CLAVE} />}
    >
      <div className="mx-auto max-w-7xl px-5 pt-10 pb-28 sm:px-8 sm:pt-16">
        <p className="volanta text-municipal-600">MODO NORTE+ · Mi cuenta</p>
        <h1 className="titulo mt-5 text-4xl text-tinta-900 sm:text-6xl">
          {sesion.claveTemporal ? "Elegí tu contraseña" : "Mi contraseña"}
        </h1>
        <p className="mt-4 text-sm break-all text-slate-500">
          {sesion.nombre} · {sesion.email}
        </p>

        <div className="mt-8 max-w-xl space-y-6">
          {!sesion.tieneClave ? (
            <>
              <Alerta tipo="info" titulo="Tu cuenta ingresa con CiDiTuc">
                No tiene una contraseña acá, así que no hay nada que cambiar.
                La clave con la que entrás es la de tu Ciudadano Digital, y se
                cambia en CiDiTuc.
              </Alerta>
              <BotonLink href={destinoSegunRol(sesion.rol)} variante="contorno">
                Volver
              </BotonLink>
            </>
          ) : (
            <>
              {sesion.claveTemporal && (
                <Alerta
                  tipo="advertencia"
                  titulo="Entraste con una clave temporal"
                >
                  Esa clave te la dio la Municipalidad, así que la conoce
                  alguien más. Antes de seguir tenés que cambiarla por una que
                  sepas sólo vos. Hasta entonces no vas a poder usar el resto
                  de la plataforma.
                </Alerta>
              )}

              {recienCambiada && (
                <Alerta tipo="exito" titulo="Listo: cambiaste tu contraseña">
                  Desde ahora entrás con la nueva. Las sesiones que tenías
                  abiertas en otros dispositivos se cerraron.
                </Alerta>
              )}

              <div className="rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-9">
                <FormularioClave
                  volverA={destino}
                  temporal={sesion.claveTemporal}
                />
              </div>

              <p className="text-sm leading-relaxed text-slate-600">
                {sesion.claveTemporal
                  ? "¿No tenés la clave temporal o no te funciona? Pedile otra a la Dirección de Inteligencia Artificial de la Municipalidad."
                  : "Si alguna vez la olvidás, pedile a la Dirección de Inteligencia Artificial de la Municipalidad que te la restablezca: no hay recuperación automática por correo."}
              </p>
            </>
          )}
        </div>
      </div>
    </CascaronPlataforma>
  );
}
