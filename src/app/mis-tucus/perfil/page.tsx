import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { cerrarSesion } from "@/actions/auth";
import { InstalarApp } from "@/components/tucus/app/instalar-app";
import { TucusEnElCelular } from "@/components/tucus/app/tucus-en-el-celular";
import { iniciales, Tarjeta, TituloDeBloque } from "@/components/tucus/billetera";
import { destinoParaCambiarClave, destinoSegunRol } from "@/lib/destinos";
import { requerirSesion } from "@/lib/session";

export const metadata = { title: "Perfil" };

export const dynamic = "force-dynamic";

function Fila({ href, children, detalle }: { href: string; children: ReactNode; detalle?: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-[#102641]">{children}</span>
          {detalle && <span className="block text-sm text-slate-500">{detalle}</span>}
        </span>
        <span aria-hidden="true" className="text-xl text-slate-400">
          ›
        </span>
      </Link>
    </li>
  );
}

/** Quién es, instalar la app, los enlaces a lo demás y cómo se juntan los Tucus. */
export default async function Perfil() {
  const sesion = await requerirSesion();
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  return (
    <>
      <div className="bg-[#145ACB] px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8 text-center text-white lg:flex lg:items-center lg:gap-6 lg:rounded-[28px] lg:px-10 lg:py-8 lg:text-left">
        <span className="mx-auto grid size-20 shrink-0 place-items-center rounded-full bg-white/20 text-2xl font-semibold lg:mx-0">
          {iniciales(sesion.nombre)}
        </span>
        <div className="min-w-0">
          <h1 className="mt-3 text-2xl font-bold break-words lg:mt-0 lg:text-3xl">{sesion.nombre}</h1>
          <p className="mt-1 text-sm break-all text-white/80">{sesion.email}</p>
        </div>
      </div>

      <div className="space-y-6 px-5 pt-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0 lg:px-0 lg:pt-8">
        <div className="lg:hidden">
          <InstalarApp />
        </div>
        <TucusEnElCelular />

        <Tarjeta className="overflow-hidden p-0">
          <ul className="divide-y divide-slate-100">
            <Fila href="/mis-tucus/cupones" detalle="Los que pediste en los locales">
              Mis cupones
            </Fila>
            <Fila href="/mis-tucus/beneficios" detalle="Descuentos del Mercado del Norte">
              Beneficios
            </Fila>
            {sesion.rol === "COMERCIANTE" && (
              <Fila href={destinoSegunRol(sesion.rol)} detalle="Caja, regla y QR de tu local">
                Mi local
              </Fila>
            )}
            {sesion.tieneClave && (
              // Después del cambio vuelve acá, a la app.
              <Fila href={destinoParaCambiarClave("/mis-tucus/perfil")}>Cambiar la contraseña</Fila>
            )}
            {/* La única salida al sitio, y dicha como tal. */}
            <Fila href="/" detalle="Sale de la app: historia y novedades">
              Ir al sitio del Mercado del Norte
            </Fila>
          </ul>
        </Tarjeta>

        <section id="como-funcionan" className="scroll-mt-6 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <TituloDeBloque>Cómo se juntan los Tucus</TituloDeBloque>
          <Tarjeta>
            <ol className="space-y-4 text-sm leading-relaxed text-slate-600">
              <li>
                <strong className="block text-[#102641]">1. Escaneá el QR de la caja</strong>
                Está en el mostrador de cada local. Lo escaneás desde el botón del medio de la app.
              </li>
              <li>
                <strong className="block text-[#102641]">2. El vendedor te carga los Tucus</strong>
                Según la regla de ese local, por ejemplo 1 Tucu cada $1.000 de compra. Aunque no
                compres, te puede cargar la visita: una por día.
              </li>
              <li>
                <strong className="block text-[#102641]">3. Se usan en el mismo local</strong>
                Los Tucus de cada local son de ese local. Muy pronto vas a poder usarlos por beneficios.
              </li>
            </ol>
            <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
              Son puntos: no son dinero y no se pasan a otra persona. Cada movimiento queda registrado
              y la Municipalidad lo puede auditar.
            </p>
          </Tarjeta>
        </section>

        <form action={cerrarSesion}>
          <button
            type="submit"
            className="h-12 w-full rounded-2xl bg-white font-semibold text-rose-700 transition-colors hover:bg-rose-50"
          >
            Salir
          </button>
        </form>
      </div>
    </>
  );
}
