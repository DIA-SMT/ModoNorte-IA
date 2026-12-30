import Image from "next/image";
import { redirect } from "next/navigation";

import { EncabezadoDePantalla, Tarjeta, TarjetaDeLocal } from "@/components/tucus/billetera";
import { destinoSegunRol } from "@/lib/destinos";
import { requerirSesion } from "@/lib/session";
import { textoDeRegla } from "@/lib/tucus";
import { billeteraDelUsuario, reglaVigente } from "@/lib/tucus-datos";

export const metadata = { title: "Mis locales" };

export const dynamic = "force-dynamic";

/** Una tarjeta por local donde la persona tiene Tucus, con la regla de cada uno. */
export default async function MisLocales() {
  const sesion = await requerirSesion();
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const { locales } = await billeteraDelUsuario(sesion.id);
  const reglas = await Promise.all(locales.map((l) => reglaVigente(l.comercioId)));

  return (
    <>
      <EncabezadoDePantalla titulo="Mis locales" />
      <div className="space-y-3 px-4 lg:px-0">
        <p className="px-1 pb-1 text-sm leading-relaxed text-slate-600">
          Los Tucus de cada local son de ese local: se suman y se usan ahí.
        </p>
        {locales.length === 0 ? (
          <Tarjeta className="flex items-center gap-4">
            <Image src="/tucus/tucus-cara.webp" alt="" width={64} height={64} className="size-16 shrink-0 rounded-full" />
            <p className="text-sm leading-relaxed text-slate-600">
              <span className="block font-semibold text-[#102641]">Todavía no tenés Tucus</span>
              Escaneá el QR de la caja de un local y vas a ver su tarjeta acá.
            </p>
          </Tarjeta>
        ) : (
          <ul className="space-y-3 lg:grid lg:grid-cols-3 lg:gap-4 lg:space-y-0">
            {locales.map((l, i) => {
              const regla = reglas[i];
              return (
                <li key={l.comercioId}>
                  <TarjetaDeLocal
                    id={l.comercioId}
                    nombre={l.nombre}
                    saldo={l.saldo}
                    foto={l.foto}
                    regla={regla ? textoDeRegla(regla) : undefined}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
