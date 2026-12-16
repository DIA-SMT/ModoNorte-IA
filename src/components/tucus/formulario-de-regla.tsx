"use client";

import { useState } from "react";

import { guardarReglaDelLocal } from "@/actions/tucus";
import { BotonEnvio } from "@/components/ui/boton-envio";

interface Props {
  /** La regla de hoy: lo que trae el formulario al abrirse. */
  pesosPorTucu: number;
  tucusPorVisita: number;
}

const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const NUMERO = new Intl.NumberFormat("es-AR");

/** Las compras del ejemplo: una chica, una mediana y una grande. */
const EJEMPLOS = [3_500, 12_500, 48_000];

function tucus(cantidad: number): string {
  return `${NUMERO.format(cantidad)} ${cantidad === 1 ? "Tucu" : "Tucus"}`;
}

/** «1.000» → 1000; «1.000,50» → 1000.5. `null` si no se entiende. */
function leerPesos(texto: string): number | null {
  const limpio = texto.replace(/[\s$]/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(limpio)) return null;
  return Number(limpio.replaceAll(".", "").replace(",", "."));
}

/**
 * La regla del local, con un ejemplo que cambia mientras se escribe: antes de
 * guardar, el dueño ve cuántos Tucus daría una compra de verdad.
 *
 * El servidor vuelve a validar todo; el ejemplo es sólo para ver.
 */
export function FormularioDeRegla({ pesosPorTucu, tucusPorVisita }: Props) {
  const [pesos, setPesos] = useState(PESOS.format(pesosPorTucu));
  const [visita, setVisita] = useState(String(tucusPorVisita));

  const valor = leerPesos(pesos);
  const valido = valor !== null && valor >= 1 && valor <= 100_000;

  return (
    <form action={guardarReglaDelLocal} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="pesos" className="text-sm font-medium text-tinta-900">
            Pesos de compra por cada Tucu
          </label>
          <div className="mt-1 flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-municipal-500">
            <span aria-hidden="true" className="text-slate-500">
              $
            </span>
            <input
              id="pesos"
              name="pesos"
              value={pesos}
              onChange={(evento) => setPesos(evento.target.value)}
              inputMode="decimal"
              autoComplete="off"
              required
              aria-describedby="ayuda-pesos"
              className="h-11 w-full min-w-0 bg-transparent px-2 text-lg tabular-nums focus:outline-none"
            />
          </div>
          <p id="ayuda-pesos" className="mt-1 text-xs text-slate-500">
            Entre $1 y $100.000. Por ejemplo, con $1.000 una compra de $12.500 da 12 Tucus.
          </p>
        </div>
        <div>
          <label htmlFor="visita" className="text-sm font-medium text-tinta-900">
            Tucus por visita sin compra
          </label>
          <input
            id="visita"
            name="visita"
            value={visita}
            onChange={(evento) => setVisita(evento.target.value.replace(/\D/g, "").slice(0, 2))}
            inputMode="numeric"
            autoComplete="off"
            required
            aria-describedby="ayuda-visita"
            className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-lg tabular-nums focus:border-municipal-500 focus:outline-none"
          />
          <p id="ayuda-visita" className="mt-1 text-xs text-slate-500">
            De 0 a 50. Una vez por día y por persona. Con 0, el local no da Tucus por visita.
          </p>
        </div>
      </div>

      <div aria-live="polite" className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-700/15">
        <p className="text-sm font-semibold text-emerald-900">Así quedaría</p>
        {valido ? (
          <ul className="mt-2 space-y-1 text-sm text-emerald-900">
            {EJEMPLOS.map((compra) => (
              <li key={compra}>
                Una compra de ${PESOS.format(compra)} →{" "}
                <strong>{tucus(Math.floor((compra * 100) / Math.round(valor * 100)))}</strong>
              </li>
            ))}
            <li>
              Una visita sin compra → <strong>{tucus(Number(visita || "0"))}</strong>
            </li>
          </ul>
        ) : (
          <p className="mt-2 text-sm text-emerald-900">
            Escribí un importe entre $1 y $100.000 para ver el ejemplo.
          </p>
        )}
      </div>

      <p className="text-sm leading-relaxed text-slate-600">
        La regla nueva vale para las cargas de ahora en adelante. Lo que ya se
        cargó no cambia.
      </p>
      <BotonEnvio textoEnviando="Guardando…">Guardar la regla</BotonEnvio>
    </form>
  );
}
