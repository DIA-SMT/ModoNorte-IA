import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { entrarDesdeCidituc } from "@/actions/cidituc";
import { Encabezado } from "@/components/sitio/encabezado";
import { Pie } from "@/components/sitio/pie";
import { BotonEnvio } from "@/components/ui/boton-envio";
import {
  COOKIE_PENDIENTE,
  leerPendiente,
  nombreDePila,
} from "@/lib/cidituc-pendiente";
import { cuentaPorDocumento } from "@/lib/cidituc-vecino";
import { prisma } from "@/lib/db";

export const metadata: Metadata = {
  title: "Entrar desde CiDiTuc",
  robots: { index: false, follow: false },
};

/**
 * Donde aterriza quien tocó el botón del Mercado en CiDiTuc
 * (`/auth/cidituc/acceso`): un saludo con su nombre y un clic para entrar.
 *
 * El nombre es la medida de seguridad, no un adorno: si alguien le mandó a esta
 * persona un enlace armado con su propia cuenta, acá ve un nombre que no es el
 * suyo antes de entrar. Ver `src/lib/cidituc-pendiente.ts`.
 */
export default async function PaginaDesdeCidituc() {
  const persona = await leerPendiente(
    (await cookies()).get(COOKIE_PENDIENTE)?.value,
  );
  if (!persona) redirect("/ingresar?error=cidituc-acceso-vencido");

  // Sólo para elegir las palabras: a dónde va lo decide la acción.
  const cuenta = await cuentaPorDocumento(persona.documento);
  const local = cuenta
    ? await prisma.comercio.findUnique({
        where: { usuarioId: cuenta.id },
        select: { nombre: true },
      })
    : null;
  const esAdmin = cuenta?.rol === "ADMIN";
  const pila = nombreDePila(persona.nombre);

  return (
    <>
      <Encabezado solido />
      <main className="bg-papel-50">
        <div className="mx-auto max-w-7xl px-5 pt-36 pb-28 sm:px-8 sm:pt-44">
          <div className="max-w-xl rounded-3xl border border-tinta-900/10 bg-white p-7 sm:p-10">
            <p className="volanta text-municipal-600">MODO NORTE+</p>
            <h1 className="titulo mt-4 text-4xl text-tinta-900 sm:text-5xl">
              {pila ? `Hola, ${pila}` : "Hola"}
            </h1>
            <p className="mt-4 leading-relaxed text-slate-600">
              {persona.nombre ? (
                <>
                  Te reconocimos por CiDiTuc como{" "}
                  <strong className="font-semibold text-tinta-900">
                    {persona.nombre}
                  </strong>
                  .{" "}
                </>
              ) : (
                "Te reconocimos por CiDiTuc. "
              )}
              {esAdmin
                ? "Tu cuenta es de administración."
                : local
                  ? `Tu local es «${local.nombre}».`
                  : "Si tenés un local en el Mercado del Norte, lo podés sumar. Si no, entrá a ver los beneficios."}
            </p>

            <div className="mt-8 space-y-3">
              <form action={entrarDesdeCidituc}>
                <input type="hidden" name="destino" value="local" />
                <BotonEnvio tamanio="lg" ancho textoEnviando="Entrando…">
                  {esAdmin
                    ? "Entrar a la administración"
                    : local
                      ? "Entrar a mi local"
                      : "Sumar mi local"}
                </BotonEnvio>
              </form>
              {!esAdmin && (
                <form action={entrarDesdeCidituc}>
                  <input type="hidden" name="destino" value="vecino" />
                  <BotonEnvio
                    tamanio="lg"
                    ancho
                    variante="contorno"
                    textoEnviando="Entrando…"
                  >
                    Ver los beneficios
                  </BotonEnvio>
                </form>
              )}
            </div>

            <p className="mt-7 border-t border-dashed border-tinta-900/15 pt-5 text-sm text-slate-600">
              {pila ? `¿No sos ${pila}?` : "¿Es otra cuenta?"}{" "}
              {/* Un enlace y no `Link`: es una ruta que redirige a CiDiTuc,
                  que ahí pide CUIL y clave. */}
              <a
                href="/auth/cidituc/ingresar"
                className="font-medium text-municipal-600 underline underline-offset-4 hover:text-municipal-700"
              >
                Ingresá con tu CiDiTuc
              </a>
            </p>
          </div>
        </div>
      </main>
      <Pie />
    </>
  );
}
