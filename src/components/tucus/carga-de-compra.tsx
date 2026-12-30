"use client";

import { useState } from "react";

import { cargarCompraEnCaja } from "@/actions/tucus";
import { estilosBoton } from "@/components/ui/boton";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { cn } from "@/lib/cn";

interface Props {
  cliente: { usuarioId: string; nombre: string };
  /** Cuánto cuesta un Tucu en este local, en centavos. */
  centavosPorTucu: number;
  /** La clave de este intento: si el formulario se manda dos veces, carga una. */
  clave: string;
  /** El importe con que volver, en pesos, si la carga anterior no salió. */
  pesosIniciales?: string;
  /** La visita de hoy, si todavía se le puede sumar: va junto con la compra. */
  visita: { tucus: number } | null;
  /** Si la visita no va, por qué, en una línea (por ejemplo, «ya la sumó hoy»). */
  sinVisita?: string | null;
  /** Volver con la visita apagada, si así estaba en el intento anterior. */
  visitaInicial?: boolean;
}

/** Hasta $9.999.999: el servidor acepta hasta $5.000.000 y avisa si se pasa. */
const MAXIMO_DE_CIFRAS = 7;

const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const NUMERO = new Intl.NumberFormat("es-AR");

/** El botón grande y azul, como en la app de Tucus. */
const BOTON =
  "h-14 rounded-2xl bg-[#145ACB] text-lg font-semibold hover:bg-[#0F4BAE] active:bg-[#0D3F94] disabled:bg-slate-300 disabled:opacity-100";

const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "borrar"] as const;

function tucus(cantidad: number): string {
  return `${NUMERO.format(cantidad)} ${cantidad === 1 ? "Tucu" : "Tucus"}`;
}

function soloCifras(texto: string): string {
  return texto.replace(/\D/g, "").replace(/^0+/, "").slice(0, MAXIMO_DE_CIFRAS);
}

/**
 * La compra en la caja, en dos pasos: el importe —con el cálculo de Tucus a
 * la vista mientras se escribe— y la revisión antes de confirmar.
 *
 * Los Tucus que se muestran son una cuenta para el vendedor: al servidor sólo
 * van el importe y la regla que vio, y los Tucus los calcula él. Si la regla
 * cambió en el medio, no carga y lo avisa.
 *
 * Los importes van en pesos enteros: con una regla de pesos, los centavos no
 * cambian los Tucus de nadie.
 *
 * La visita del día va en la misma carga, prendida de entrada: quien compra
 * también vino. Se apaga con el interruptor.
 */
export function CargaDeCompra({
  cliente,
  centavosPorTucu,
  clave,
  pesosIniciales = "",
  visita,
  sinVisita = null,
  visitaInicial = true,
}: Props) {
  const [cifras, setCifras] = useState(() => soloCifras(pesosIniciales));
  const [revisando, setRevisando] = useState(false);
  const [ticket, setTicket] = useState("");
  const [conVisita, setConVisita] = useState(visita !== null && visitaInicial);

  const pesos = cifras === "" ? 0 : Number(cifras);
  const cantidad = Math.floor((pesos * 100) / centavosPorTucu);
  const deLaVisita = conVisita && visita ? visita.tucus : 0;
  const total = cantidad + deLaVisita;
  const pesosPorTucu = centavosPorTucu / 100;
  const falta = Math.max(0, pesosPorTucu - pesos);

  function tocar(tecla: (typeof TECLAS)[number]): void {
    setCifras((actual) => {
      if (tecla === "borrar") return actual.slice(0, -1);
      const nuevo = (actual + tecla).replace(/^0+/, "");
      return nuevo.length > MAXIMO_DE_CIFRAS ? actual : nuevo;
    });
  }

  if (revisando && cantidad > 0) {
    return (
      <form action={cargarCompraEnCaja} className="space-y-4">
        <input type="hidden" name="cliente" value={cliente.usuarioId} />
        <input type="hidden" name="importe" value={cifras} />
        <input type="hidden" name="clave" value={clave} />
        <input type="hidden" name="regla" value={centavosPorTucu} />
        <input type="hidden" name="visita" value={deLaVisita > 0 ? "1" : "0"} />

        <h2 className="text-xl font-bold text-[#102641]">Revisá antes de confirmar</h2>
        <dl className="divide-y divide-slate-200/70 rounded-2xl vidrio-hundido">
          {[
            ["Cliente", cliente.nombre],
            ["Importe de la compra", `$${PESOS.format(pesos)}`],
            ["Regla del local", `1 Tucu cada $${PESOS.format(pesosPorTucu)}`],
            ...(deLaVisita > 0
              ? [
                  ["Por la compra", `+${tucus(cantidad)}`],
                  ["Por la visita de hoy", `+${tucus(deLaVisita)}`],
                ]
              : []),
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="flex items-baseline justify-between gap-4 px-4 py-3">
              <dt className="text-sm text-slate-600">{rotulo}</dt>
              <dd className="text-right font-semibold text-[#102641]">{valor}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4 px-4 py-3">
            <dt className="text-sm text-slate-600">Va a sumar</dt>
            <dd className="text-right text-2xl font-bold text-[#087350]">+{tucus(total)}</dd>
          </div>
        </dl>

        <div>
          <label htmlFor="ticket" className="text-sm font-medium text-[#102641]">
            N.º de ticket <span className="font-normal text-slate-500">(si tenés)</span>
          </label>
          <input
            id="ticket"
            name="ticket"
            value={ticket}
            onChange={(evento) => setTicket(evento.target.value.toUpperCase().slice(0, 30))}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-describedby="ayuda-ticket"
            className="mt-1 block h-12 w-full rounded-2xl vidrio-hundido px-4 font-mono text-lg uppercase ring-2 ring-transparent focus:ring-[#145ACB] focus:outline-none"
          />
          <p id="ayuda-ticket" className="mt-1 text-xs text-slate-500">
            Con el número, el mismo ticket no se puede cargar dos veces.
          </p>
        </div>

        <BotonEnvio ancho textoEnviando="Cargando…" className={BOTON}>
          Confirmar · +{tucus(total)}
        </BotonEnvio>
        <button
          type="button"
          onClick={() => setRevisando(false)}
          className="block w-full py-2 text-center text-sm font-medium text-slate-600 hover:text-tinta-900"
        >
          Corregir el importe
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="importe" className="text-sm font-medium text-slate-600">
          Importe de la compra
        </label>
        <div className="mt-1 flex items-baseline gap-2 rounded-2xl vidrio-hundido px-4 py-3 ring-2 ring-transparent focus-within:ring-[#145ACB]">
          <span aria-hidden="true" className="text-3xl font-semibold text-slate-400">
            $
          </span>
          <input
            id="importe"
            value={cifras === "" ? "" : PESOS.format(pesos)}
            onChange={(evento) => setCifras(soloCifras(evento.target.value))}
            onKeyDown={(evento) => {
              if (evento.key === "Enter" && cantidad > 0) setRevisando(true);
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            aria-describedby="calculo"
            className="w-full min-w-0 bg-transparent text-4xl font-bold tabular-nums text-[#102641] placeholder:text-slate-300 focus:outline-none"
          />
        </div>
        <p id="calculo" aria-live="polite" className="mt-2 min-h-6 text-base">
          {pesos === 0 ? (
            <span className="text-slate-500">1 Tucu cada ${PESOS.format(pesosPorTucu)}</span>
          ) : cantidad > 0 ? (
            <span className="font-semibold text-[#087350]">
              Suma +{tucus(total)}
              {deLaVisita > 0 && (
                <span className="font-normal text-slate-600"> ({NUMERO.format(cantidad)} + {NUMERO.format(deLaVisita)} de la visita)</span>
              )}
            </span>
          ) : (
            <span className="text-slate-600">
              Faltan ${PESOS.format(falta)} para el primer Tucu
            </span>
          )}
        </p>
      </div>

      {visita ? (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[#EAF7F3] px-4 py-3">
          <span className="min-w-0">
            <span className="block font-semibold text-[#102641]">Sumar la visita de hoy</span>
            <span className="block text-sm text-slate-600">+{tucus(visita.tucus)}, una vez por día</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={conVisita}
            onChange={(evento) => setConVisita(evento.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition-colors peer-checked:bg-[#087350] peer-focus-visible:ring-2 peer-focus-visible:ring-[#145ACB] peer-focus-visible:ring-offset-2 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
          />
        </label>
      ) : (
        sinVisita && <p className="rounded-2xl bg-slate-100 px-4 py-2 text-sm text-slate-600">{sinVisita}</p>
      )}

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Teclado numérico">
        {TECLAS.map((tecla) => (
          <button
            key={tecla}
            type="button"
            onClick={() => tocar(tecla)}
            aria-label={tecla === "borrar" ? "Borrar una cifra" : undefined}
            className={cn(
              "h-14 rounded-2xl text-2xl font-semibold tabular-nums transition-colors",
              tecla === "borrar"
                ? "text-slate-500 hover:bg-slate-100 active:bg-slate-200"
                : "vidrio-hundido text-[#102641] hover:bg-slate-200/70 active:bg-slate-200",
            )}
          >
            {tecla === "borrar" ? "⌫" : tecla}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={cantidad === 0}
        onClick={() => setRevisando(true)}
        className={cn(estilosBoton("primario", "md", true), BOTON)}
      >
        Revisar
      </button>
    </div>
  );
}
