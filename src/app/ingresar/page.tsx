import type { Metadata } from "next";

import { AccesosDemo } from "@/components/auth/accesos-demo";
import { BotonCidituc } from "@/components/auth/boton-cidituc";
import { FormularioIngreso } from "@/components/auth/formulario-ingreso";
import { AlTopeAlSalir } from "@/components/plataforma/al-tope-al-salir";
import { Encabezado } from "@/components/sitio/encabezado";
import { Pie } from "@/components/sitio/pie";
import { Alerta } from "@/components/ui/alerta";
import { hayIngresoCidituc } from "@/lib/cidituc";
import { demoEnEsteNavegador } from "@/lib/demo-navegador";
import {
  esRutaInternaSegura,
  PARAMETRO_SESION_VENCIDA,
  VALOR_SESION_VENCIDA,
} from "@/lib/destinos";
import { fechaYHora } from "@/lib/fechas";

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
  "cidituc-acceso-vencido":
    "Pasó demasiado tiempo desde que tocaste el botón en CiDiTuc. Volvé a tocarlo o ingresá desde acá.",
  "cidituc-sesion":
    "Te identificamos en CiDiTuc pero no pudimos abrir tu sesión. Volvé a intentar en unos minutos.",
  "cidituc-cuenta-administracion":
    "Ese correo corresponde a una cuenta de administración, que no se abre con CiDiTuc. Ingresá con tu correo y tu contraseña, en «Comercios y administración».",
};

/** Para un código que no está en la tabla: mejor decir algo que no decir nada. */
const ERROR_CIDITUC_GENERICO =
  "No pudimos completar el ingreso con CiDiTuc. Probá de nuevo en unos minutos.";

export const metadata: Metadata = {
  title: "Ingresar",
  description:
    "Acceso a MODO NORTE+: los vecinos, con CiDiTuc; los comercios del Mercado del Norte y la administración, con correo y contraseña.",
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

  // Accesos de demostración: sólo si la demostración existe ahora **y** este
  // navegador abrió antes el enlace secreto. Se decide acá, en el servidor;
  // con `null` no se dibuja el bloque ni queda nada suyo en el HTML —ni un
  // contenedor vacío, ni un comentario—: la página es la de siempre. Lo que
  // de verdad protege no es esto sino la acción, que vuelve a verificar todo
  // (src/actions/demo.ts).
  const demo = await demoEnEsteNavegador();

  return (
    <>
      <AlTopeAlSalir />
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

            {demo && (
              <AccesosDemo
                hasta={fechaYHora(demo.vence, new Date())}
                aviso={primero(parametros.demo)}
                publica={demo.publica}
                volverA={destino}
              />
            )}

            {/*
              Dos puertas, cada una con su nombre, para que nadie pruebe la
              que no es: los vecinos entran con CiDiTuc —que es lo que verifica
              quiénes son— y no tienen contraseña acá; los comercios a los que
              la Municipalidad les creó una cuenta, y la administración, entran
              con correo y contraseña.

              No hay «registrate» porque no existe: las cuentas de vecino se
              crean solas al entrar por CiDiTuc y las de comercio las crea la
              Municipalidad.
            */}
            <section
              aria-labelledby="ingreso-cidituc"
              className="rounded-3xl border border-tinta-900/10 bg-white p-7 sm:p-9"
            >
              <p className="volanta text-municipal-600">
                Para guardar y canjear beneficios
              </p>
              <h2
                id="ingreso-cidituc"
                className="titulo mt-3 text-2xl text-tinta-900"
              >
                Vecinos
              </h2>

              {cidituc ? (
                <>
                  <p className="mt-3 leading-relaxed text-slate-600">
                    Entrá con tu Ciudadano Digital. No hace falta registrarse:
                    la primera vez que ingreses, tu cuenta se crea sola. Si
                    tenés un local y ya usás CiDiTuc, también es por acá.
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
                    El ingreso de los vecinos va a ser con CiDiTuc, la
                    identidad digital de la Municipalidad, y se abre
                    próximamente. No hace falta registrarse ni pedir una
                    cuenta: cuando esté, vas a entrar con tu Ciudadano
                    Digital.
                  </span>
                </p>
              )}
            </section>

            <section
              aria-labelledby="ingreso-con-clave"
              className="rounded-3xl border border-tinta-900/10 bg-white p-7 sm:p-9"
            >
              <p className="volanta text-municipal-600">
                Con correo y contraseña
              </p>
              <h2
                id="ingreso-con-clave"
                className="titulo mt-3 text-2xl text-tinta-900"
              >
                Comercios y administración
              </h2>
              <p className="mt-3 leading-relaxed text-slate-600">
                Si la Municipalidad te dio una cuenta para tu local, entrá
                acá. La primera vez vas a usar la clave temporal que te
                pasaron, y enseguida la cambiás por una tuya. También entra
                por acá el personal de la Municipalidad.
              </p>
              <div className="mt-6">
                <FormularioIngreso volverA={destino} />
              </div>
              {/* No hay recuperación automática: no hay correo saliente, y
                  quién puede pedir una clave nueva lo decide una persona. La
                  administración la restablece desde `/admin/cuentas`. */}
              <p className="mt-6 border-t border-dashed border-tinta-900/15 pt-5 text-sm leading-relaxed text-slate-600">
                <strong className="font-semibold text-tinta-900">
                  ¿Olvidaste la contraseña o no te anda la clave temporal?
                </strong>{" "}
                Pedile una nueva a la Dirección de Inteligencia Artificial de
                la Municipalidad, que es la que crea las cuentas de los
                comercios.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Pie />
    </>
  );
}
