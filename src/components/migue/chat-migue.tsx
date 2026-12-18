"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { EnlaceMigue } from "@/lib/migue/enlaces";
import { ESTILO_SOBRE_LA_BARRA, useBurbujaMovible } from "./burbuja-movible";
import { RetratoMigue } from "./retrato-migue";
import { TextoMigue } from "./texto-migue";

/**
 * El chat de Migue (estándar DIA, 05-migue §9; adaptado de CementerIA): la
 * burbuja «Preguntale a Migue» abajo a la derecha, que se puede arrastrar, y
 * el panel de unos 390 × 580 px. Con la estética de las apps: azul municipal,
 * fondo gris claro y el filete amarillo → celeste → azul en la cabecera.
 *
 * - **No modal**: no tapa la página ni atrapa el foco. Esc lo cierra y el
 *   foco vuelve a la burbuja; al abrirlo, el foco va al campo.
 * - **Accesible**: el historial es una región viva (`aria-live="polite"`) con
 *   los prefijos «Vos:» y «Migue:», el «Migue está escribiendo» es un
 *   `role="status"`, el error un `role="alert"` con «Reintentar».
 * - Lo que escribe el modelo se dibuja con elementos de React: nunca como HTML.
 * - La conversación vive mientras no se recargue la página. No se guarda en
 *   ningún lado.
 */

export interface MensajeChat {
  rol: "usuario" | "migue";
  texto: string;
  enlaces?: EnlaceMigue[];
}

export interface SugerenciaChat {
  pregunta: string;
  /** Con respuesta: se contesta acá mismo, sin llamar a nadie (las preguntas de cada pantalla). */
  respuesta?: string;
}

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#145ACB]";

function Icono({ d, className = "h-4 w-4" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONO_CERRAR = "M18 6 6 18M6 6l12 12";
const ICONO_ENVIAR = "M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z";
const ICONO_IR = "M7 17 17 7M8 7h9v9";
const ICONO_REINTENTAR = "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5";
const ICONO_PREGUNTA = "M12 21a9 9 0 1 0-9-9c0 1.6.4 3.1 1.1 4.4L3 21l4.6-1.1A9 9 0 0 0 12 21zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.3M12 16.5h.01";

export function ChatMigue({
  endpoint,
  clavePosicion,
  subtitulo,
  bienvenida,
  sugerencias,
  sugerenciasSiempre = false,
  maximo,
  cuerpoExtra,
  rutaIngreso = "/ingresar",
}: {
  endpoint: string;
  /** Dónde guarda el navegador la posición de la burbuja. */
  clavePosicion: string;
  subtitulo: string;
  bienvenida: ReactNode;
  sugerencias: readonly SugerenciaChat[];
  /** Las sugerencias quedan al pie después de cada respuesta (las de la pantalla, en las apps). */
  sugerenciasSiempre?: boolean;
  /** El largo máximo de la pregunta (src/lib/migue/limites.ts). */
  maximo: number;
  /** Lo que se manda además de la pregunta (en las apps, la app y la pantalla). */
  cuerpoExtra?: Record<string, unknown>;
  /** A dónde volver a ingresar si la sesión venció. */
  rutaIngreso?: string;
}) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const [errorUltima, setErrorUltima] = useState<string | null>(null);
  const [sinSesion, setSinSesion] = useState(false);
  const burbuja = useBurbujaMovible(clavePosicion);
  const botonRef = useRef<HTMLButtonElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const campoRef = useRef<HTMLTextAreaElement>(null);

  // Lo nuevo, a la vista. Una respuesta de Migue se muestra desde la pregunta
  // que la pidió (debajo pueden venir las sugerencias, y bajar hasta el fondo
  // la dejaría cortada arriba); lo demás, el fondo de la lista.
  useEffect(() => {
    const lista = listaRef.current;
    if (!lista) return;
    const ultima = mensajes.at(-1);
    const burbujas = lista.querySelectorAll<HTMLElement>("[data-mensaje]");
    const elemento = burbujas[burbujas.length - 2] ?? burbujas[burbujas.length - 1];
    if (ultima?.rol === "migue" && !cargando && errorUltima === null && elemento) {
      lista.scrollTo({ top: Math.max(0, elemento.getBoundingClientRect().top - lista.getBoundingClientRect().top + lista.scrollTop - 12) });
    } else {
      lista.scrollTo({ top: lista.scrollHeight });
    }
  }, [mensajes, cargando, errorUltima]);

  // Al abrir, el foco va al campo. El panel recién deja de estar oculto (la
  // transición de visibilidad tarda un cuadro o dos según el navegador), así
  // que se reintenta unas veces hasta que quede puesto.
  useEffect(() => {
    if (!abierto) return;
    const intentos = [0, 60, 160, 320, 640].map((ms) =>
      window.setTimeout(() => {
        const campo = campoRef.current;
        if (campo && document.activeElement !== campo) campo.focus();
      }, ms),
    );
    return () => intentos.forEach((t) => window.clearTimeout(t));
  }, [abierto]);

  const cerrar = useCallback(() => {
    setAbierto(false);
    window.setTimeout(() => botonRef.current?.focus(), 0);
  }, []);

  /** Una pregunta con su respuesta escrita: se contesta acá, sin llamar a nadie. */
  const responderEscrita = useCallback((pregunta: string, respuesta: string) => {
    setErrorUltima(null);
    setMensajes((prev) => [...prev, { rol: "usuario", texto: pregunta }, { rol: "migue", texto: respuesta }]);
  }, []);

  const enviar = useCallback(
    async (pregunta: string) => {
      const limpia = pregunta.replace(/\s+/g, " ").trim();
      if (!limpia || cargando) return;
      setErrorUltima(null);
      setTexto("");
      // Los turnos anteriores, sin el actual (que va en `pregunta`).
      const historial = mensajes.slice(-8).map((m) => ({ rol: m.rol, texto: m.texto }));
      setMensajes((prev) => [...prev, { rol: "usuario", texto: limpia }]);
      setCargando(true);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pregunta: limpia, historial, ...cuerpoExtra }),
        });
        if (res.status === 401) {
          setMensajes((prev) => prev.slice(0, -1));
          setSinSesion(true);
          return;
        }
        const datos = (await res.json().catch(() => null)) as { respuesta?: string; enlaces?: EnlaceMigue[]; error?: string } | null;
        if (res.status === 400 && datos?.error) {
          setMensajes((prev) => [...prev, { rol: "migue", texto: datos.error ?? "" }]);
          return;
        }
        if (!res.ok || typeof datos?.respuesta !== "string") throw new Error(String(res.status));
        setMensajes((prev) => [...prev, { rol: "migue", texto: datos.respuesta ?? "", enlaces: Array.isArray(datos.enlaces) ? datos.enlaces.slice(0, 3) : [] }]);
      } catch {
        setErrorUltima(limpia);
      } finally {
        setCargando(false);
        campoRef.current?.focus();
      }
    },
    [cargando, cuerpoExtra, endpoint, mensajes],
  );

  const hechas = new Set(mensajes.filter((m) => m.rol === "usuario").map((m) => m.texto));
  const pendientes = sugerencias.filter((s) => !hechas.has(s.pregunta));
  const mostrarSugerencias = !cargando && !sinSesion && (mensajes.length === 0 || sugerenciasSiempre) && pendientes.length > 0;

  return (
    <div data-migue="" className="print:hidden">
      {!abierto ? (
        <button
          ref={botonRef}
          type="button"
          data-migue-burbuja=""
          aria-label="Abrir el chat con Migue, el asistente de MODO NORTE+"
          aria-expanded={false}
          aria-controls={`${id}-panel`}
          title="Tocá para preguntar; arrastrá para moverla"
          style={burbuja.style}
          {...burbuja.handlers}
          onClick={(e) => {
            burbuja.handlers.onClick(e);
            if (!e.defaultPrevented) setAbierto(true);
          }}
          className={`fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#145ACB] text-white shadow-[0_12px_28px_-10px_rgb(20_90_203/0.7)] ring-2 ring-white transition-[background-color,transform] duration-150 hover:bg-[#0F4AAE] active:scale-95 sm:h-auto sm:w-auto sm:gap-2.5 sm:py-1.5 sm:pl-1.5 sm:pr-4 ${FOCO}`}
        >
          <RetratoMigue prioridad className="h-11 w-11 ring-2 ring-[#F5D90A]" />
          <span className="hidden text-sm font-semibold sm:inline">Preguntale a Migue</span>
        </button>
      ) : null}

      <section
        id={`${id}-panel`}
        role="dialog"
        aria-modal="false"
        aria-labelledby={`${id}-titulo`}
        aria-describedby={`${id}-subtitulo`}
        data-abierto={abierto ? "" : undefined}
        inert={!abierto}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            cerrar();
          }
        }}
        style={{ transformOrigin: "bottom right", ...ESTILO_SOBRE_LA_BARRA }}
        className={`fixed right-4 z-50 flex h-[min(580px,calc(100dvh-2rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[22px] border border-[#DCE3EE] bg-white text-[#102641] shadow-[0_24px_48px_-16px_rgb(16_38_65/0.45)] transition-[opacity,transform,visibility] duration-200 ease-out motion-reduce:transition-none ${
          abierto ? "visible translate-y-0 scale-100 opacity-100" : "pointer-events-none invisible translate-y-2 scale-95 opacity-0"
        }`}
      >
        <header className="relative flex items-center gap-3 bg-[#145ACB] px-4 py-3 text-white">
          <RetratoMigue className="h-10 w-10 ring-2 ring-white/40" />
          <div className="min-w-0 flex-1">
            <h2 id={`${id}-titulo`} className="text-base font-semibold leading-tight">
              Migue
            </h2>
            <p id={`${id}-subtitulo`} className="truncate text-xs text-white/80">
              {subtitulo}
            </p>
          </div>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar el chat con Migue"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/90 hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Icono d={ICONO_CERRAR} className="h-5 w-5" />
          </button>
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-linear-to-r from-[#F5D90A] via-[#33ADFF] to-[#145ACB]" />
        </header>

        <div ref={listaRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F3F5F9] px-4 py-4" aria-live="polite">
          {mensajes.length === 0 && !sinSesion ? (
            <div className="flex items-start gap-3">
              <RetratoMigue className="h-16 w-16 ring-2 ring-[#F5D90A]" />
              <div className="rounded-2xl rounded-tl-md bg-white px-3.5 py-3 text-[0.9375rem] leading-relaxed shadow-[0_6px_16px_-12px_rgb(16_38_65/0.4)]">{bienvenida}</div>
            </div>
          ) : null}

          {mensajes.map((m, i) => (
            <div
              key={i}
              data-mensaje=""
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.rol === "usuario" ? "ml-auto rounded-br-md bg-[#145ACB] text-white" : "mr-auto rounded-bl-md border border-[#E3E8F0] bg-white text-[#102641]"
              }`}
            >
              <span className="sr-only">{m.rol === "migue" ? "Migue: " : "Vos: "}</span>
              {/* Lo de Migue, con su formato (negritas, listas); lo de la persona, tal cual lo escribió. */}
              {m.rol === "migue" ? <TextoMigue texto={m.texto} /> : <p className="whitespace-pre-wrap">{m.texto}</p>}
              {m.enlaces?.length ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {m.enlaces.map((e) => (
                    <li key={e.href}>
                      <Link
                        href={e.href}
                        className={`inline-flex min-h-8 items-center gap-1 rounded-full bg-[#EAF1FC] px-3 text-[0.8125rem] font-semibold text-[#145ACB] hover:bg-[#DCE8FB] ${FOCO}`}
                      >
                        {e.etiqueta}
                        <Icono d={ICONO_IR} className="h-3.5 w-3.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}

          {cargando ? (
            <p role="status" className="mr-auto flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-[#E3E8F0] bg-white px-3.5 py-3 text-[#4A5F80]">
              <span className="sr-only">Migue está escribiendo</span>
              <span aria-hidden="true" className="flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:0ms] motion-reduce:animate-none" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:120ms] motion-reduce:animate-none" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:240ms] motion-reduce:animate-none" />
              </span>
            </p>
          ) : null}

          {errorUltima !== null ? (
            <div role="alert" className="mr-auto max-w-[88%] rounded-2xl border border-[#F3C9C5] bg-[#FDEBEA] px-3.5 py-2.5 text-sm text-[#B42318]">
              <p>No pude responder por un problema de conexión.</p>
              <button
                type="button"
                onClick={() => {
                  setMensajes((prev) => prev.slice(0, -1));
                  void enviar(errorUltima);
                }}
                className={`mt-1.5 inline-flex items-center gap-1 font-semibold underline underline-offset-2 ${FOCO}`}
              >
                <Icono d={ICONO_REINTENTAR} className="h-3.5 w-3.5" />
                Reintentar
              </button>
            </div>
          ) : null}

          {sinSesion ? (
            <div className="rounded-2xl border border-[#E3E8F0] bg-white px-3.5 py-3 text-sm">
              <p>Se venció tu sesión. Ingresá de nuevo para seguir preguntando.</p>
              <a href={rutaIngreso} className={`mt-2 inline-flex min-h-9 items-center rounded-full bg-[#145ACB] px-4 font-semibold text-white hover:bg-[#0F4AAE] ${FOCO}`}>
                Ingresar
              </a>
            </div>
          ) : null}

          {mostrarSugerencias ? (
            <section aria-label="Preguntas sugeridas" className="pt-1">
              {mensajes.length > 0 ? <p className="mb-2 text-xs font-semibold text-[#4A5F80]">También te puedo contestar</p> : null}
              <ul className="grid gap-2">
                {pendientes.map((s) => (
                  <li key={s.pregunta}>
                    <button
                      type="button"
                      onClick={() => (s.respuesta ? responderEscrita(s.pregunta, s.respuesta) : void enviar(s.pregunta))}
                      className={`w-full rounded-xl border border-[#DCE3EE] bg-white px-3.5 py-2.5 text-left text-sm transition-colors duration-150 hover:border-[#145ACB] hover:bg-[#EAF1FC] ${FOCO}`}
                    >
                      {s.pregunta}
                    </button>
                  </li>
                ))}
                {sugerenciasSiempre ? (
                  <li>
                    <button
                      type="button"
                      onClick={() => campoRef.current?.focus()}
                      className={`inline-flex w-full items-center gap-2 rounded-xl px-3.5 py-2 text-left text-sm font-semibold text-[#145ACB] hover:bg-[#EAF1FC] ${FOCO}`}
                    >
                      <Icono d={ICONO_PREGUNTA} className="h-4 w-4 shrink-0" />
                      Otra consulta
                    </button>
                  </li>
                ) : null}
              </ul>
            </section>
          ) : null}
        </div>

        {!sinSesion ? (
          <form
            className="flex items-end gap-2 border-t border-[#E3E8F0] bg-white px-3 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              void enviar(texto);
            }}
          >
            <label htmlFor={`${id}-campo`} className="sr-only">
              Escribí tu pregunta para Migue
            </label>
            <textarea
              id={`${id}-campo`}
              ref={campoRef}
              rows={1}
              value={texto}
              maxLength={maximo}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                // Enter envía; Shift+Enter, otra línea.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void enviar(texto);
                }
              }}
              placeholder="Escribí tu pregunta…"
              autoComplete="off"
              className={`max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-[#CBD5E3] bg-white px-3 py-2 text-sm text-[#102641] placeholder:text-[#6B7A93] ${FOCO}`}
            />
            <button
              type="submit"
              disabled={cargando || texto.trim() === ""}
              aria-label="Enviar la pregunta"
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#145ACB] text-white hover:bg-[#0F4AAE] disabled:opacity-40 ${FOCO}`}
            >
              <Icono d={ICONO_ENVIAR} className="h-4 w-4" />
            </button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
