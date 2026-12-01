"use client";

import { useState } from "react";

import { Revelar } from "@/components/movimiento/revelar";
import { Barras } from "@/components/plataforma/barras";
import { TarjetaPromo } from "@/components/plataforma/tarjeta-promo";
import {
  RESULTADOS_SEMANA,
  RUBROS,
  SUGERENCIAS_IA,
  type Rubro,
} from "@/lib/ejemplos";

const CAMPO =
  "mt-2 w-full rounded-xl border border-tinta-900/15 bg-white px-4 py-3 text-base text-tinta-900 transition-colors duration-300 placeholder:text-slate-400 focus:border-municipal-500 focus:outline-none";

/**
 * Panel del comerciante (prototipo): arma una promoción y la ve como la verá
 * el vecino, mientras la escribe. No guarda nada todavía.
 */
export function PanelComerciante() {
  const [titulo, setTitulo] = useState("");
  const [detalle, setDetalle] = useState("");
  const [sello, setSello] = useState("");
  const [vigencia, setVigencia] = useState("Todos los días");
  const [rubro, setRubro] = useState<Rubro>("Gastronomía");
  const [aviso, setAviso] = useState(false);

  return (
    <div className="space-y-20">
      <section className="grid gap-10 lg:grid-cols-[1fr_0.8fr] lg:gap-16">
        <Revelar>
          <p className="volanta mb-3 text-municipal-600">Marketing y promociones</p>
          <h2 className="titulo text-4xl text-tinta-900">Creá una promoción</h2>
          <form
            className="mt-8 grid gap-5 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setAviso(true);
            }}
          >
            <label className="text-sm font-medium text-tinta-900 sm:col-span-2">
              Título
              <input
                className={CAMPO}
                value={titulo}
                maxLength={48}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej.: Pizza de parado, como antes"
              />
            </label>
            <label className="text-sm font-medium text-tinta-900 sm:col-span-2">
              Detalle
              <textarea
                className={CAMPO}
                rows={3}
                value={detalle}
                maxLength={120}
                onChange={(e) => setDetalle(e.target.value)}
                placeholder="Contá en una línea de qué se trata"
              />
            </label>
            <label className="text-sm font-medium text-tinta-900">
              Sello
              <input
                className={CAMPO}
                value={sello}
                maxLength={8}
                onChange={(e) => setSello(e.target.value)}
                placeholder="2×1, 20 %…"
              />
            </label>
            <label className="text-sm font-medium text-tinta-900">
              Rubro
              <select
                className={CAMPO}
                value={rubro}
                onChange={(e) => setRubro(e.target.value as Rubro)}
              >
                {RUBROS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-tinta-900 sm:col-span-2">
              Vigencia
              <input
                className={CAMPO}
                value={vigencia}
                maxLength={28}
                onChange={(e) => setVigencia(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <button
                type="submit"
                className="rounded-full bg-tinta-900 px-8 py-3.5 text-sm font-semibold text-white transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-municipal-500"
              >
                Publicar promoción
              </button>
              <p role="status" className="text-sm text-slate-500">
                {aviso &&
                  "Esto es un prototipo: la promoción todavía no se guarda."}
              </p>
            </div>
          </form>
        </Revelar>

        <Revelar demora={150} className="lg:sticky lg:top-28 lg:self-start">
          <p className="volanta mb-5 text-slate-400">Así la ve el vecino</p>
          <TarjetaPromo
            promo={{
              local: "Tu local",
              rubro,
              titulo,
              detalle,
              sello,
              vigencia,
            }}
            className="h-auto min-h-80"
          />
        </Revelar>
      </section>

      <section className="grid gap-10 lg:grid-cols-[0.8fr_1fr] lg:gap-16">
        <Revelar className="rounded-3xl border border-tinta-900/10 bg-white p-8">
          <Barras
            titulo="Beneficios canjeados esta semana"
            unidad="canjes"
            datos={RESULTADOS_SEMANA.map((d) => ({
              nombre: d.dia,
              valor: d.canjes,
            }))}
          />
        </Revelar>

        <div>
          <Revelar>
            <h2 className="titulo text-4xl text-tinta-900">
              Tu asistente de <span className="italic">IA</span>
            </h2>
          </Revelar>
          <ul className="mt-8 space-y-4">
            {SUGERENCIAS_IA.map((s, i) => (
              <Revelar como="li" key={s.titulo} demora={i * 110}>
                <div className="group rounded-3xl bg-tinta-950 p-7 text-white transition-transform duration-700 ease-[var(--ease-salida)] hover:-translate-y-1">
                  <p className="flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-acento-400 uppercase">
                    <span className="size-1.5 rotate-45 bg-acento-400" />
                    Sugerencia {i + 1}
                  </p>
                  <h3 className="titulo mt-3 text-2xl">{s.titulo}</h3>
                  <p className="mt-2 leading-relaxed text-white/65">{s.texto}</p>
                  <p className="mt-5 text-sm font-semibold text-white">
                    {s.accion}{" "}
                    <span
                      aria-hidden="true"
                      className="inline-block transition-transform duration-500 group-hover:translate-x-1.5"
                    >
                      →
                    </span>
                  </p>
                </div>
              </Revelar>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
