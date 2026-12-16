"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { avisarEnCaja, consultarCaja } from "@/actions/tucus";

type Estado =
  | { tipo: "avisando" }
  | { tipo: "esperando"; local: { id: string; nombre: string }; venceEn: number }
  | {
      tipo: "cargada";
      local: { id: string; nombre: string };
      tucus: number;
      /** El importe de la compra, si hubo compra. */
      importeCentavos: number | null;
      conVisita: boolean;
      saldoEnLocal: number;
    }
  | { tipo: "vencida"; local: { id: string; nombre: string } }
  | { tipo: "error"; titulo: string; texto: string };

const CADA_CUANTO = 3000;
const NUMERO = new Intl.NumberFormat("es-AR");
const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

function tucus(cantidad: number): string {
  return `${NUMERO.format(cantidad)} ${cantidad === 1 ? "TUCU" : "TUCUS"}`;
}

/** «por tu compra de $12.500 y tu visita», «por tu visita»… */
function porQue(importeCentavos: number | null, conVisita: boolean): string {
  if (importeCentavos === null) return "por tu visita";
  const compra = `por tu compra de $${PESOS.format(importeCentavos / 100)}`;
  return conVisita ? `${compra} y tu visita` : compra;
}

function minutosYSegundos(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const ERRORES: Record<string, { titulo: string; texto: string }> = {
  "no-encontrado": {
    titulo: "Este QR no es de ninguna caja",
    texto: "Puede que el local lo haya cambiado. Pedí que te muestren el QR de la caja de hoy.",
  },
  "comercio-no-aprobado": {
    titulo: "Este local todavía no carga Tucus",
    texto: "Su alta en MODO NORTE+ está en revisión.",
  },
  propio: {
    titulo: "Es tu propio local",
    texto: "Los Tucus de tu local son para tus clientes. Para probar, usá otra cuenta.",
  },
  "es-admin": {
    titulo: "Esta cuenta no junta Tucus",
    texto: "Es una cuenta del personal municipal.",
  },
  ritmo: {
    titulo: "Escaneaste muchas veces seguidas",
    texto: "Esperá unos minutos y volvé a probar.",
  },
  "sin-sesion": {
    titulo: "Se cerró tu sesión",
    texto: "Entrá de nuevo con tu cuenta y volvé a escanear el QR.",
  },
  error: {
    titulo: "No pudimos avisarle a la caja",
    texto: "Probá de nuevo en un momento.",
  },
};

/**
 * Lo que ve el cliente después de escanear el QR de una caja.
 *
 * Al abrirse le avisa a la caja que está ahí, y después pregunta cada tres
 * segundos si ya le cargaron. Cuando sí, lo dice en grande: cuántos Tucus,
 * en qué local y por qué compra. Si pasan los 15 minutos sin carga, ofrece
 * avisar de nuevo.
 */
export function LlegadaACaja({ codigo }: { codigo: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "avisando" });
  const [ahora, setAhora] = useState(() => Date.now());
  const avisado = useRef(false);

  const avisar = useCallback(async () => {
    setEstado({ tipo: "avisando" });
    const resultado = await avisarEnCaja(codigo);
    if (resultado.ok) {
      setEstado({
        tipo: "esperando",
        local: resultado.comercio,
        venceEn: Date.now() + 15 * 60 * 1000,
      });
    } else {
      setEstado({ tipo: "error", ...(ERRORES[resultado.motivo] ?? ERRORES.error!) });
    }
  }, [codigo]);

  // Una sola vez al abrir (en desarrollo React monta dos veces).
  useEffect(() => {
    if (avisado.current) return;
    avisado.current = true;
    void avisar();
  }, [avisar]);

  // Mientras espera: el reloj y la pregunta a la caja.
  const local = estado.tipo === "esperando" ? estado.local : null;
  useEffect(() => {
    if (!local) return;
    const reloj = window.setInterval(() => setAhora(Date.now()), 1000);
    const consulta = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const respuesta = await consultarCaja(local.id);
      if (respuesta.estado === "cargada") {
        setEstado({
          tipo: "cargada",
          local,
          tucus: respuesta.tucus,
          importeCentavos: respuesta.compra?.importeCentavos ?? null,
          conVisita: respuesta.visita !== null,
          saldoEnLocal: respuesta.saldoEnLocal,
        });
      } else if (respuesta.estado === "vencida") {
        setEstado({ tipo: "vencida", local });
      }
    }, CADA_CUANTO);
    return () => {
      window.clearInterval(reloj);
      window.clearInterval(consulta);
    };
  }, [local]);

  if (estado.tipo === "avisando") {
    return (
      <Tarjeta>
        <p aria-live="polite" className="py-10 text-center text-lg text-slate-600">
          Avisándole a la caja…
        </p>
      </Tarjeta>
    );
  }

  if (estado.tipo === "error") {
    return (
      <Tarjeta>
        <h1 className="titulo text-3xl text-tinta-900">{estado.titulo}</h1>
        <p className="mt-3 leading-relaxed text-slate-600">{estado.texto}</p>
        <Link href="/mis-tucus" className="mt-6 inline-block font-semibold text-municipal-700">
          Ir a Mis Tucus →
        </Link>
      </Tarjeta>
    );
  }

  if (estado.tipo === "cargada") {
    return (
      <section
        aria-live="polite"
        className="rounded-3xl bg-[#EAF7F3] px-6 py-9 text-center ring-1 ring-[#087350]/20"
      >
        <Image
          src="/tucus/tucus-cara.webp"
          alt=""
          width={112}
          height={112}
          className="mx-auto size-24 drop-shadow-md"
        />
        <p className="mt-5 text-sm font-semibold tracking-wide text-[#087350] uppercase">
          {estado.local.nombre}
        </p>
        <h1 className="titulo mt-2 text-4xl leading-tight text-[#0b3d2e] sm:text-5xl">
          Sumaste {tucus(estado.tucus)}
        </h1>
        <p className="mt-3 text-lg text-[#0b3d2e]/80">
          {porQue(estado.importeCentavos, estado.conVisita)}
        </p>
        <p className="mt-6 text-sm text-[#0b3d2e]/80">
          Ahora tenés {NUMERO.format(estado.saldoEnLocal)} en {estado.local.nombre}.
        </p>
        <Link
          href="/mis-tucus"
          className="mt-8 inline-flex h-14 items-center justify-center rounded-2xl bg-[#087350] px-8 text-lg font-semibold text-white hover:bg-[#065c40]"
        >
          Ver mis Tucus
        </Link>
      </section>
    );
  }

  if (estado.tipo === "vencida") {
    return (
      <Tarjeta>
        <h1 className="titulo text-3xl text-tinta-900">Se pasó el tiempo</h1>
        <p className="mt-3 leading-relaxed text-slate-600">
          Pasaron 15 minutos y la caja de {estado.local.nombre} no te cargó
          nada. Si todavía estás ahí, avisale de nuevo.
        </p>
        <button
          type="button"
          onClick={() => void avisar()}
          className="mt-6 h-14 w-full rounded-2xl bg-municipal-500 text-lg font-semibold text-white hover:bg-municipal-600"
        >
          Avisar de nuevo
        </button>
      </Tarjeta>
    );
  }

  return (
    <Tarjeta>
      <p className="text-sm font-semibold tracking-wide text-municipal-600 uppercase">
        Estás en la caja
      </p>
      <h1 className="titulo mt-2 text-4xl text-tinta-900">{estado.local.nombre}</h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-700">
        Avisale a quien te atiende: te ve en su pantalla y te carga los Tucus
        de tu compra.
      </p>
      <div aria-live="polite" className="mt-6 flex items-center gap-3 rounded-2xl bg-papel-50 px-4 py-3">
        <span aria-hidden="true" className="size-3 animate-pulse rounded-full bg-emerald-500" />
        <span className="text-slate-700">Esperando la carga…</span>
        <span className="ml-auto font-mono text-sm text-slate-500 tabular-nums">
          {minutosYSegundos(estado.venceEn - ahora)}
        </span>
      </div>
      <p className="mt-4 text-sm text-slate-500">
        Dejá esta pantalla abierta: cuando te carguen, aparece acá.
      </p>
    </Tarjeta>
  );
}

function Tarjeta({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-tinta-900/10 bg-white p-6 shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] sm:p-8">
      {children}
    </section>
  );
}
