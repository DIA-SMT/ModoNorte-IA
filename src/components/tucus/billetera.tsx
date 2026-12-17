import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { fechaYHora } from "@/lib/fechas";
import { conSigno, textoDelMovimiento } from "@/lib/tucus";
import type { RenglonDeLibreta } from "@/lib/tucus-datos";

/*
  Las piezas de la app de Tucus, con el lenguaje de las billeteras virtuales:
  arriba un bloque de color con el saldo, tarjetas blancas de radio grande y
  cada local con su propio color, como una tarjeta de puntos.

  El amarillo de la Municipalidad (#F5D90A, el `acento-400` del sitio) va
  en poco y en lo que importa: el botón de escanear, la «hoja» delante de los
  títulos y las curvas del bloque azul, como en los portales municipales.
*/

/** El amarillo municipal y el texto que va encima (contraste 12:1). */
export const AMARILLO = "#F5D90A";

/**
 * La «hoja» amarilla: un pétalo inclinado que va delante de los títulos. Es la
 * firma de los portales de la Municipalidad.
 */
export function Hoja({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block h-3.5 w-2.5 shrink-0 -skew-x-12 rounded-[0.7rem_0.15rem_0.7rem_0.15rem] bg-[#F5D90A]",
        className,
      )}
    />
  );
}

/**
 * Las curvas de abajo de un bloque azul, celeste y amarilla. Van adentro de un
 * contenedor `relative`; el color de la última es el del fondo de la página.
 */
export function CurvasMunicipales({ fondo = "#F3F5F9", className }: { fondo?: string; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 48"
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-10 w-full", className)}
    >
      <path d="M0 22C90 2 190 4 270 16s100 14 130 4v28H0z" fill="#2EB1FF" />
      <path d="M0 30C100 12 200 14 280 26s90 12 120 4v18H0z" fill="#F5D90A" />
      <path d="M0 38C110 22 210 24 290 34s80 10 110 4v10H0z" fill={fondo} />
    </svg>
  );
}

const NUMERO = new Intl.NumberFormat("es-AR");

export function formatearNumero(n: number): string {
  return NUMERO.format(n);
}

/** Los colores de las tarjetas de los locales: firmes, con texto blanco encima. */
const COLORES = ["#C2562B", "#0F6E56", "#534AB7", "#9D3B62", "#1F6FB2", "#8A5A12"] as const;

function indiceDe(id: string): number {
  let suma = 0;
  for (const letra of id) suma = (suma * 31 + letra.charCodeAt(0)) >>> 0;
  return suma % COLORES.length;
}

/** El color de un local: siempre el mismo para el mismo local. */
export function colorDeLocal(id: string): string {
  return COLORES[indiceDe(id)] ?? COLORES[0];
}

/** El nombre sin el «Local 12 · » de adelante, para la inicial. */
function nombreCorto(nombre: string): string {
  return nombre.replace(/^(local|isla|puesto)\s+\d+\s*·\s*/i, "").trim() || nombre;
}

/** Las iniciales de una persona: «Vecina Demo» → «VD». */
export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const letras = (partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "");
  return letras.toUpperCase() || "?";
}

/** La inicial del local en un círculo de su color. */
export function InicialDeLocal({ id, nombre, className }: { id: string; nombre: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: colorDeLocal(id) }}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full text-lg font-bold text-white", className)}
    >
      {(nombreCorto(nombre)[0] ?? "?").toUpperCase()}
    </span>
  );
}

/** La tarjeta de puntos de un local: su color, su nombre y el saldo. */
export function TarjetaDeLocal({
  id,
  nombre,
  saldo,
  regla,
  compacta = false,
}: {
  id: string;
  nombre: string;
  saldo: number;
  regla?: string;
  compacta?: boolean;
}) {
  return (
    <Link
      href={`/mis-tucus/local/${id}`}
      style={{ backgroundColor: colorDeLocal(id) }}
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-[22px] p-4 text-white transition-transform active:scale-[0.98]",
        compacta ? "h-32 w-40 shrink-0 snap-start lg:w-auto" : "min-h-36",
      )}
    >
      {/* Un dibujo suave de fondo, para que no sea un bloque plano. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -bottom-10 size-36 rounded-full border-[18px] border-white/10"
      />
      <span className={cn("relative font-semibold leading-snug", compacta ? "line-clamp-2 text-sm" : "text-lg")}>
        {nombre}
      </span>
      <span className="relative">
        <span className={cn("block leading-none font-bold tabular-nums", compacta ? "text-3xl" : "text-4xl")}>
          {NUMERO.format(saldo)}
        </span>
        <span className="mt-1 block text-xs font-medium tracking-wide text-white/80">
          TUCUS{regla ? ` · ${regla}` : ""}
        </span>
      </span>
    </Link>
  );
}

/** Un movimiento de la libreta: qué, dónde, cuándo y cómo quedó el saldo del local. */
export function FilaDeMovimiento({
  movimiento,
  ahora,
  conLocal = true,
}: {
  movimiento: RenglonDeLibreta;
  ahora: Date;
  conLocal?: boolean;
}) {
  const positivo = movimiento.cantidad > 0;
  const que = textoDelMovimiento(movimiento.motivo, movimiento.local, movimiento.importeCentavos);
  return (
    <li>
      <Link
        href={`/mis-tucus/movimientos/${movimiento.id}`}
        className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-3.5 transition-colors hover:bg-slate-50 active:bg-slate-100"
      >
        {conLocal && movimiento.comercioId && movimiento.local ? (
          <InicialDeLocal id={movimiento.comercioId} nombre={movimiento.local} />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-full text-lg font-bold",
              positivo ? "bg-[#EAF7F3] text-[#087350]" : "bg-rose-50 text-rose-700",
            )}
          >
            {positivo ? "+" : "−"}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-[#102641]">
            {conLocal && movimiento.local ? movimiento.local : que}
          </p>
          <p className="text-sm leading-snug text-slate-500">
            {conLocal && movimiento.local && `${que} · `}
            {fechaYHora(movimiento.creadoEn, ahora)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className={cn("font-bold tabular-nums", positivo ? "text-[#087350]" : "text-rose-700")}>
            {conSigno(movimiento.cantidad)}
          </p>
          {movimiento.saldoEnLocal !== null && (
            <p className="text-xs text-slate-500 tabular-nums">Quedan {NUMERO.format(movimiento.saldoEnLocal)}</p>
          )}
        </div>
        <span aria-hidden="true" className="-mr-1 shrink-0 text-slate-300">›</span>
      </Link>
    </li>
  );
}

/** Una tarjeta blanca de la app. */
export function Tarjeta({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-[22px] bg-white p-5", className)}>{children}</section>;
}

/** El título de un bloque, con un enlace opcional a la derecha («Ver todo»). */
export function TituloDeBloque({
  children,
  enlace,
}: {
  children: ReactNode;
  enlace?: { href: string; texto: string };
}) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
      <h2 className="flex items-center gap-2 text-lg font-bold text-[#102641]">
        <Hoja />
        {children}
      </h2>
      {enlace && (
        <Link href={enlace.href} className="text-sm font-semibold text-[#145ACB]">
          {enlace.texto} →
        </Link>
      )}
    </div>
  );
}

/** El encabezado de las pantallas de adentro: volver y el título. */
export function EncabezadoDePantalla({
  titulo,
  volverA = "/mis-tucus",
  oscuro = false,
}: {
  titulo: string;
  volverA?: string;
  oscuro?: boolean;
}) {
  return (
    <header
      className={cn(
        "flex items-center gap-2 px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-3 print:hidden",
        !oscuro && "lg:px-0 lg:pt-0 lg:pb-6",
      )}
    >
      <Link
        href={volverA}
        aria-label="Volver"
        className={cn(
          "grid size-11 place-items-center rounded-full transition-colors",
          // En la computadora las secciones están en la barra lateral: volver al inicio de cada app sobra.
          (volverA === "/mis-tucus" || volverA === "/negocios/panel") && "lg:hidden",
          oscuro ? "text-white hover:bg-white/15" : "text-[#102641] hover:bg-slate-200/70",
        )}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>
      {titulo && (
        <h1 className={cn("text-xl font-bold lg:text-3xl", oscuro ? "text-white" : "text-[#102641]")}>{titulo}</h1>
      )}
    </header>
  );
}
