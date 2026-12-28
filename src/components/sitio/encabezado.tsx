"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { cn } from "@/lib/cn";

const ENLACES = [
  { href: "/#historia", texto: "Historia" },
  { href: "/#nuevo-mercado", texto: "El nuevo mercado" },
  { href: "/#modo-norte", texto: "Modo Norte+" },
  { href: "/#tucus", texto: "Tucus" },
  { href: "/locales", texto: "Locales" },
];

interface Props {
  /** `true` en páginas sin hero oscuro: el encabezado arranca ya sólido. */
  solido?: boolean;
}

/**
 * Encabezado fijo. Sobre el hero es transparente con letra blanca; al bajar
 * se vuelve papel esmerilado. Arriba de todo, una línea amarilla marca cuánto
 * se lleva leído de la página.
 */
export function Encabezado({ solido = false }: Props) {
  const [bajo, setBajo] = useState(solido);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    const barra = document.getElementById("barra-lectura");
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      const y = window.scrollY;
      setBajo(solido || y > 40);
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (barra) {
        barra.style.transform = `scaleX(${total > 0 ? Math.min(1, y / total) : 0})`;
      }
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    return () => {
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [solido]);

  const claro = !bajo && !abierto;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,backdrop-filter] duration-500",
        claro
          ? "bg-transparent"
          : "bg-papel-50/85 shadow-[0_1px_0_0_rgb(5_23_55/0.08)] backdrop-blur-xl",
      )}
    >
      <div
        id="barra-lectura"
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-acento-400"
      />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:h-[4.5rem] sm:px-8">
        <Link
          href="/"
          aria-label="Mercado del Norte — Ir al inicio"
          className="group flex items-center gap-3 rounded-md"
        >
          <Image
            src="/logo.png"
            alt=""
            width={38}
            height={38}
            priority
            className="shrink-0 transition-transform duration-700 ease-[var(--ease-salida)] group-hover:rotate-[-8deg] group-hover:scale-105"
          />
          <span className="flex flex-col leading-none">
            <span
              className={cn(
                "titulo text-[1.12rem] transition-colors duration-500",
                claro ? "text-white" : "text-tinta-900",
              )}
            >
              Mercado del Norte
            </span>
            <span
              className={cn(
                "mt-1 text-[0.62rem] font-medium tracking-[0.2em] uppercase transition-colors duration-500",
                claro ? "text-white/65" : "text-slate-500",
              )}
            >
              San Miguel de Tucumán
            </span>
          </span>
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          {ENLACES.map((e) => (
            <Link
              key={e.href}
              href={e.href}
              className={cn(
                "group relative rounded-full px-4 py-2 text-sm font-medium transition-colors duration-300",
                claro
                  ? "text-white/80 hover:text-white"
                  : "text-slate-600 hover:text-tinta-900",
              )}
            >
              {e.texto}
              <span
                aria-hidden="true"
                className="absolute inset-x-4 bottom-1 h-px origin-left scale-x-0 bg-current transition-transform duration-500 ease-[var(--ease-salida)] group-hover:scale-x-100"
              />
            </Link>
          ))}
          <Link
            href="/beneficios"
            className={cn(
              "ml-3 rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5",
              claro
                ? "bg-white text-tinta-900 hover:bg-acento-400"
                : "bg-tinta-900 text-white hover:bg-municipal-500",
            )}
          >
            Beneficios
          </Link>
        </nav>

        <button
          type="button"
          aria-expanded={abierto}
          aria-controls="menu-movil"
          aria-label={abierto ? "Cerrar menú" : "Abrir menú"}
          onClick={() => setAbierto((v) => !v)}
          className={cn(
            "relative grid size-11 place-items-center rounded-full transition-colors lg:hidden",
            claro ? "text-white" : "text-tinta-900",
          )}
        >
          <span className="relative block h-3 w-6">
            <span
              className={cn(
                "absolute inset-x-0 top-0 h-0.5 rounded bg-current transition-transform duration-300",
                abierto && "translate-y-[5px] rotate-45",
              )}
            />
            <span
              className={cn(
                "absolute inset-x-0 bottom-0 h-0.5 rounded bg-current transition-transform duration-300",
                abierto && "-translate-y-[5px] -rotate-45",
              )}
            />
          </span>
        </button>
      </div>

      <div
        id="menu-movil"
        className={cn(
          "grid transition-[grid-template-rows] duration-500 ease-[var(--ease-salida)] lg:hidden",
          abierto ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <nav aria-label="Principal móvil" className="overflow-hidden">
          <ul className="flex flex-col gap-1 px-5 pt-2 pb-6">
            {[...ENLACES, { href: "/beneficios", texto: "Beneficios" }].map(
              (e) => (
                <li key={e.href}>
                  <Link
                    href={e.href}
                    onClick={() => setAbierto(false)}
                    tabIndex={abierto ? 0 : -1}
                    className="titulo block border-b border-tinta-900/10 py-3 text-2xl text-tinta-900"
                  >
                    {e.texto}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}
