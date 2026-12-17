import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FilaDeCupon } from "@/components/tucus/app/cupones";
import { etiquetaDePrecio } from "@/components/tucus/app/precio-en-tucus";
import { EncabezadoDePantalla, Tarjeta } from "@/components/tucus/billetera";
import { listarCuponesALaVista } from "@/lib/consultas-publicas";
import { cuposSiSonPocos } from "@/lib/cupones";
import { destinoSegunRol } from "@/lib/destinos";
import { ubicacionDeLocal } from "@/lib/etiquetas";
import { textoHasta } from "@/lib/fechas";
import { leerBusqueda } from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";
import { requerirSesion } from "@/lib/session";
import { saldosPorLocal } from "@/lib/tucus-datos";

export const metadata: Metadata = { title: "Beneficios" };

export const dynamic = "force-dynamic";

type Parametros = Record<string, string | string[] | undefined>;

const RUTA = "/mis-tucus/beneficios";

function hrefDePagina(pagina: number, q: string): string {
  const parametros = new URLSearchParams();
  if (q) parametros.set("q", q);
  if (pagina > 1) parametros.set("pagina", String(pagina));
  const texto = parametros.toString();
  return texto ? `${RUTA}?${texto}` : RUTA;
}

/**
 * Los beneficios de los locales del Mercado, dentro de la app: la misma lista
 * que /beneficios (la misma consulta y la misma regla de «a la vista»), con el
 * dibujo de la billetera y sin salir de ella.
 */
export default async function BeneficiosEnLaApp({ searchParams }: { searchParams: Promise<Parametros> }) {
  const [sesion, parametros] = await Promise.all([requerirSesion(), searchParams]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const q = leerBusqueda(parametros.q);
  const ahora = new Date();
  const [{ cupones, total, pagina, paginas }, saldos] = await Promise.all([
    // Con la cuenta: suma los cupones que se pagan con Tucus de sus locales.
    listarCuponesALaVista({ q, pagina: leerPagina(parametros.pagina), ahora, usuarioId: sesion.id }),
    saldosPorLocal(sesion.id),
  ]);

  return (
    <>
      <EncabezadoDePantalla titulo="Beneficios" />
      <div className="space-y-4 px-5 lg:max-w-3xl lg:px-0">
        <p className="px-1 text-sm leading-relaxed text-slate-600">
          Descuentos de los locales del Mercado, y los que canjeás con tus Tucus en los locales donde ya sos
          cliente. Pedí el cupón cuando estés en el local: el código vale 10 minutos.
        </p>

        <form action={RUTA} role="search" className="flex gap-2">
          <label htmlFor="q" className="sr-only">
            Buscar un beneficio
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={60}
            placeholder="Pizza, café, indumentaria…"
            className="h-12 min-w-0 flex-1 rounded-2xl bg-white px-4 ring-2 ring-transparent placeholder:text-slate-400 focus:ring-[#145ACB] focus:outline-none"
          />
          <button
            type="submit"
            className="h-12 shrink-0 rounded-2xl bg-[#145ACB] px-5 font-semibold text-white transition-colors hover:bg-[#0F4BAE]"
          >
            Buscar
          </button>
        </form>

        {q && (
          <p className="px-1 text-sm text-slate-500">
            {total} {total === 1 ? "beneficio" : "beneficios"} para «{q}» ·{" "}
            <Link href={RUTA} className="font-semibold text-[#145ACB]">
              Ver todos
            </Link>
          </p>
        )}

        {cupones.length === 0 ? (
          <Tarjeta className="flex items-center gap-4">
            <Image src="/tucus/tucus-cara.webp" alt="" width={64} height={64} className="size-14 shrink-0 rounded-full" />
            <p className="text-sm leading-relaxed text-slate-600">
              <span className="block font-semibold text-[#102641]">
                {q ? "No encontramos beneficios con esa palabra" : "Todavía no hay beneficios"}
              </span>
              {q
                ? "Probá con otra palabra. También puede ser que ya haya vencido."
                : "Cuando los locales publiquen sus descuentos, van a aparecer acá."}
            </p>
          </Tarjeta>
        ) : (
          <ul className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
            {cupones.map((cupon) => {
              const pocos = cuposSiSonPocos(cupon);
              return (
                <FilaDeCupon
                  key={cupon.id}
                  href={`${RUTA}/${cupon.id}`}
                  sello={cupon.sello}
                  titulo={cupon.titulo}
                  etiqueta={etiquetaDePrecio(cupon.tucusPorCanje, saldos.get(cupon.comercioId) ?? 0)}
                  local={`${cupon.comercio.nombre} · ${ubicacionDeLocal(cupon.comercio.planta, cupon.comercio.numeroLocal)}`}
                  dato={
                    pocos !== null
                      ? pocos === 1
                        ? "¡Queda 1!"
                        : `¡Quedan ${pocos}!`
                      : cupon.diasYHorarios?.trim() || textoHasta(cupon.vigenteHasta, ahora)
                  }
                />
              );
            })}
          </ul>
        )}

        {paginas > 1 && (
          <nav aria-label="Más beneficios" className="flex items-center justify-between gap-3 pt-1">
            {pagina > 1 ? (
              <Link href={hrefDePagina(pagina - 1, q)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#145ACB]">
                ← Anteriores
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm text-slate-500">
              {pagina} de {paginas}
            </span>
            {pagina < paginas ? (
              <Link href={hrefDePagina(pagina + 1, q)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#145ACB]">
                Más →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </>
  );
}
