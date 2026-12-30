import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { fechaYHora, horaDelDia } from "@/lib/fechas";
import { conSigno, textoDelMovimiento } from "@/lib/tucus";
import type { RenglonDeLibreta } from "@/lib/tucus-datos";

/*
  Las piezas de la app de Tucus, con el lenguaje de las billeteras virtuales:
  arriba una foto completa con el saldo sobre un vidrio, hojas de vidrio para el
  contenido y cada local con su foto y su propio color. Las capas, la
  cuadrícula y la escala de letra están explicadas en `src/app/apps.css`.

  El amarillo de la Municipalidad (#F5D90A, el `acento-400` del sitio) va
  en poco y en lo que importa: el botón de escanear, la «hoja» delante de los
  títulos y las curvas de la portada, como en los portales municipales.
*/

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
      className={cn("grid size-12 shrink-0 place-items-center rounded-full text-lg font-bold text-white", className)}
    >
      {(nombreCorto(nombre)[0] ?? "?").toUpperCase()}
    </span>
  );
}

/**
 * La tarjeta de un local: su foto completa (o su color, si no tiene), el
 * nombre y, al pie, el saldo sobre un vidrio.
 */
export function TarjetaDeLocal({
  id,
  nombre,
  saldo,
  foto,
  regla,
  compacta = false,
}: {
  id: string;
  nombre: string;
  saldo: number;
  foto: string | null;
  regla?: string;
  compacta?: boolean;
}) {
  const color = colorDeLocal(id);
  return (
    <Link
      href={`/mis-tucus/local/${id}`}
      style={{ backgroundColor: color, boxShadow: `0 16px 32px -16px ${color}` }}
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-3xl p-2 text-white transition-transform active:scale-[0.98]",
        compacta ? "h-48 w-40 shrink-0 snap-start lg:w-auto" : "h-48",
      )}
    >
      {foto && (
        <Image
          src={foto}
          alt=""
          fill
          sizes={compacta ? "(min-width: 64rem) 16rem, 10rem" : "(min-width: 64rem) 22rem, 26rem"}
          className="object-cover"
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: foto
            ? `linear-gradient(180deg, color-mix(in srgb, ${color} 45%, rgb(5 18 48 / 0.85)) 0, rgb(5 18 48 / 0.25) 60%, rgb(5 18 48 / 0.5))`
            : "radial-gradient(90% 70% at 100% 0%, rgb(255 255 255 / 0.2), transparent 70%)",
        }}
      />
      <span className={cn("relative line-clamp-3 p-2 font-semibold", compacta ? "text-sm" : "text-lg")}>{nombre}</span>
      <span className="vidrio-noche relative flex flex-wrap items-baseline gap-x-2 rounded-2xl px-3 py-2">
        <span className="text-3xl font-bold tabular-nums">{NUMERO.format(saldo)}</span>
        <span className="text-xs font-medium">Tucus</span>
        {regla && <span className="ml-auto text-xs">{regla}</span>}
      </span>
    </Link>
  );
}

/** Un movimiento de la libreta: qué, dónde, cuándo y cómo quedó el saldo del local. */
export function FilaDeMovimiento({
  movimiento,
  ahora,
  conLocal = true,
  soloHora = false,
}: {
  movimiento: RenglonDeLibreta;
  ahora: Date;
  conLocal?: boolean;
  /** En una lista agrupada por día, el día ya está en el título. */
  soloHora?: boolean;
}) {
  const positivo = movimiento.cantidad > 0;
  const que = textoDelMovimiento(movimiento.motivo, movimiento.local, movimiento.importeCentavos);
  return (
    <li>
      <Link
        href={`/mis-tucus/movimientos/${movimiento.id}`}
        className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-4 transition-colors hover:bg-[#145ACB]/5 active:bg-slate-100"
      >
        {conLocal && movimiento.comercioId && movimiento.local ? (
          <InicialDeLocal id={movimiento.comercioId} nombre={movimiento.local} />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "grid size-12 shrink-0 place-items-center rounded-full text-lg font-bold",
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
            {soloHora ? `${horaDelDia(movimiento.creadoEn)} h` : fechaYHora(movimiento.creadoEn, ahora)}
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

/** Una hoja de vidrio: la superficie donde va el contenido. */
export function Tarjeta({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("vidrio rounded-3xl p-4", className)}>{children}</section>;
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
          "grid size-12 place-items-center rounded-full transition-colors",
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
        <h1 className={cn("text-2xl font-bold tracking-tight", oscuro ? "text-white" : "text-[#102641]")}>{titulo}</h1>
      )}
    </header>
  );
}
