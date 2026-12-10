import type { Metadata } from "next";

import { BotonCidituc } from "@/components/auth/boton-cidituc";
import { FormularioIngreso } from "@/components/auth/formulario-ingreso";
import { Encabezado } from "@/components/sitio/encabezado";
import { Pie } from "@/components/sitio/pie";
import { Alerta } from "@/components/ui/alerta";
import { hayIngresoCidituc } from "@/lib/cidituc";
import {
  esRutaInternaSegura,
  PARAMETRO_SESION_VENCIDA,
  VALOR_SESION_VENCIDA,
} from "@/lib/destinos";

/**
 * Qué salió mal al volver de CiDiTuc.
 *
 * Cada motivo es distinto porque se arreglan distinto: uno se reintenta, otro
 * necesita que la persona complete su cuenta en CiDiTuc y otro es un problema
 * nuestro. Un mensaje único mandaría a todos a reintentar en vano.
 *
 * Los códigos los arma `src/app/auth/cidituc/callback/route.ts`.
 */
const ERRORES_CIDITUC: Record<string, string> = {
  "cidituc-sin-token":
    "Volviste de CiDiTuc sin credenciales. Probá ingresar de nuevo.",
  "cidituc-estado":
    "El ingreso no se pudo verificar. Suele pasar si tardaste más de diez minutos o si quedaron dos pestañas abiertas: entrá de nuevo desde acá.",
  "cidituc-token-invalido":
    "CiDiTuc no reconoció la sesión. Probá ingresar de nuevo.",
  "cidituc-sin-perfil":
    "No pudimos consultar tus datos en CiDiTuc en este momento. Volvé a intentar en unos minutos.",
  "cidituc-sin-documento":
    "Tu cuenta de CiDiTuc no tiene un número de documento válido. Revisalo en ciudaddigital.smt.gob.ar y volvé a entrar.",
  "cidituc-sin-cuenta":
    "Te identificamos en CiDiTuc pero no pudimos abrir tu cuenta acá. Volvé a intentar en unos minutos.",
  "cidituc-cuenta-administracion":
    "Ese correo corresponde a una cuenta de administración, que no se abre con CiDiTuc. Ingresá con tu correo y tu contraseña, más abajo.",
};

/** Para un código que no está en la tabla: mejor decir algo que no decir nada. */
const ERROR_CIDITUC_GENERICO =
  "No pudimos completar el ingreso con CiDiTuc. Probá de nuevo en unos minutos.";

export const metadata: Metadata = {
  title: "Ingresar",
  description:
    "Acceso a MODO NORTE+ para vecinos, comerciantes del Mercado del Norte y personal de la Municipalidad.",
  robots: { index: false, follow: false },
};

type Parametros = Record<string, string | string[] | undefined>;

/** Un parámetro repetido en la URL llega como arreglo: vale el primero. */
function primero(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default async function PaginaIngresar({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const parametros = await searchParams;

  const error = primero(parametros.error);
  const mensajeCidituc = error?.startsWith("cidituc-")
    ? (ERRORES_CIDITUC[error] ?? ERROR_CIDITUC_GENERICO)
    : undefined;

  // Sólo rutas internas: un `volverA` hacia otro sitio sería una redirección
  // abierta. Acá se descarta para no ponerlo siquiera en el HTML; la acción de
  // ingreso y la vuelta de CiDiTuc lo validan de nuevo, que es lo que cuenta.
  const volverA = primero(parametros.volverA);
  const destino = esRutaInternaSegura(volverA) ? volverA : "";

  const sesionVencida =
    primero(parametros[PARAMETRO_SESION_VENCIDA]) === VALOR_SESION_VENCIDA;

  // El botón sólo aparece una vez que DITEC desplegó el login de Ciudad
  // Digital con nuestra clave. Prendido antes, la persona se autentica bien en
  // CiDiTuc y queda varada ahí, sin ningún mensaje.
  const cidituc = hayIngresoCidituc();

  return (
    <>
      <Encabezado solido />
      <main className="bg-papel-50">
        <div className="mx-auto max-w-7xl px-5 pt-36 pb-28 sm:px-8 sm:pt-44">
          <p className="volanta text-municipal-600">MODO NORTE+</p>
          <h1 className="titulo mt-5 text-5xl text-tinta-900 sm:text-6xl">
            Ingresar
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
            Para guardar y canjear beneficios, o para administrar tu local del
            Mercado del Norte.
          </p>

          <div className="mt-12 max-w-xl space-y-6">
            {sesionVencida && (
              <Alerta tipo="info">
                Tu sesión se cerró. Ingresá de nuevo para continuar.
              </Alerta>
            )}

            {mensajeCidituc && <Alerta tipo="error">{mensajeCidituc}</Alerta>}

            <section
              aria-labelledby="ingreso-cidituc"
              className="rounded-3xl border border-tinta-900/10 bg-white p-7 sm:p-9"
            >
              <h2 id="ingreso-cidituc" className="titulo text-2xl text-tinta-900">
                Vecinos y comerciantes
              </h2>

              {cidituc ? (
                <>
                  <p className="mt-3 leading-relaxed text-slate-600">
                    Entrá con tu Ciudadano Digital. No hace falta registrarse:
                    la primera vez que ingreses, tu cuenta se crea sola.
                  </p>
                  <div className="mt-7">
                    <BotonCidituc volverA={destino} />
                  </div>
                </>
              ) : (
                <p className="mt-4 flex items-start gap-3 rounded-2xl border border-acento-500 bg-acento-100 px-5 py-4 text-sm leading-relaxed text-tinta-900">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 size-2 shrink-0 rounded-full bg-acento-700"
                  />
                  <span>
                    <strong className="font-semibold">
                      Todavía no está habilitado.
                    </strong>{" "}
                    El ingreso de vecinos y comerciantes va a ser con CiDiTuc,
                    la identidad digital de la Municipalidad, y se abre
                    próximamente.
                  </span>
                </p>
              )}
            </section>

            {/* Más chico y más apagado a propósito: es la puerta de unas pocas
                personas, y no tiene que competir con la de todos los demás. */}
            <section
              aria-labelledby="ingreso-administracion"
              className="rounded-3xl border border-tinta-900/10 p-7 sm:p-9"
            >
              <h2
                id="ingreso-administracion"
                className="volanta text-slate-500"
              >
                Acceso de administración
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Sólo para el personal de la Municipalidad, con correo y
                contraseña.
              </p>
              <div className="mt-6">
                <FormularioIngreso volverA={destino} />
              </div>
            </section>
          </div>
        </div>
      </main>
      <Pie />
    </>
  );
}
