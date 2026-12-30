import { redirect } from "next/navigation";

import { EncabezadoDePantalla, FilaDeMovimiento, Tarjeta } from "@/components/tucus/billetera";
import { destinoSegunRol } from "@/lib/destinos";
import { requerirSesion } from "@/lib/session";
import { billeteraDelUsuario, marcarMovimientosVistos } from "@/lib/tucus-datos";

export const metadata = { title: "Actividad" };

export const dynamic = "force-dynamic";

const DIA = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Tucuman",
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** Todos los movimientos, de todos los locales, agrupados por día. */
export default async function Actividad() {
  const sesion = await requerirSesion();
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const ahora = new Date();
  const { movimientos } = await billeteraDelUsuario(sesion.id);
  if (movimientos[0]) await marcarMovimientosVistos(sesion.id, movimientos[0].numero);

  const dias: Array<{ dia: string; movimientos: typeof movimientos }> = [];
  for (const m of movimientos) {
    const dia = DIA.format(m.creadoEn);
    const ultimo = dias.at(-1);
    if (ultimo && ultimo.dia === dia) ultimo.movimientos.push(m);
    else dias.push({ dia, movimientos: [m] });
  }

  return (
    <>
      <EncabezadoDePantalla titulo="Actividad" />
      <div className="space-y-6 px-4 lg:max-w-3xl lg:px-0">
        {dias.length === 0 ? (
          <Tarjeta>
            <p className="text-sm text-slate-600">
              Todavía no hay movimientos. Cuando un local te cargue Tucus, lo vas a ver acá.
            </p>
          </Tarjeta>
        ) : (
          dias.map((d) => (
            <section key={d.dia}>
              <h2 className="mb-2 px-1 text-sm font-semibold text-slate-500 first-letter:uppercase">{d.dia}</h2>
              <Tarjeta className="py-1">
                <ul className="divide-y divide-[#145ACB]/10">
                  {d.movimientos.map((m) => (
                    <FilaDeMovimiento key={m.id} movimiento={m} ahora={ahora} soloHora />
                  ))}
                </ul>
              </Tarjeta>
            </section>
          ))
        )}
      </div>
    </>
  );
}
