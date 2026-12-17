"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";

import { consultarAMigue, type EstadoDeMigue } from "@/actions/migue";
import { Campo, Entrada } from "@/components/ui/campo";
import { cn } from "@/lib/cn";
import { TUCUS_POR_CANJE_MAXIMO } from "@/lib/validations/cupon";

/** Lo que Migue necesita leer del formulario. */
export interface CuponParaMigue {
  titulo: string;
  detalle: string;
  sello: string;
  condiciones: string;
}

interface Props {
  /** Vacío = regalo. */
  valor: string;
  alCambiar: (valor: string) => void;
  errores?: string[];
  /** Fijo: ya hay canjes o códigos en la mano. El servidor lo ignora igual. */
  fijo: boolean;
  /** Para pedirle el estimado a Migue con lo que está escrito. */
  cupon: CuponParaMigue;
  /** Si el servidor tiene la clave de la API. Sin ella Migue no responde. */
  migueConectado: boolean;
}

const OPCIONES = [
  {
    modo: "regalo",
    titulo: "Regalo",
    texto: "Gratis. Lo ve cualquiera, en el sitio y en la app.",
  },
  {
    modo: "tucus",
    titulo: "Con Tucus",
    texto: "Lo canjean tus clientes con los Tucus de tu local.",
  },
] as const;

/**
 * Cómo se consigue el cupón: de regalo o pagándolo con Tucus del local, al
 * precio que decide el comerciante. Al lado, Migue le sugiere un precio.
 *
 * El campo que se envía es `tucusPorCanje`: vacío si es un regalo.
 */
export function PrecioDelCupon({ valor, alCambiar, errores, fijo, cupon, migueConectado }: Props) {
  // El modo se recuerda aparte: al pasar a «Con Tucus» el precio todavía está vacío.
  const [modo, setModo] = useState<"regalo" | "tucus">(valor.trim() ? "tucus" : "regalo");
  const [ultimoPrecio, setUltimoPrecio] = useState(valor);

  function elegir(nuevo: "regalo" | "tucus"): void {
    if (fijo || nuevo === modo) return;
    setModo(nuevo);
    if (nuevo === "regalo") {
      setUltimoPrecio(valor);
      alCambiar("");
    } else {
      alCambiar(ultimoPrecio);
    }
  }

  return (
    <fieldset className="space-y-4 sm:col-span-2">
      <legend className="font-semibold text-tinta-900">¿Cómo lo consiguen?</legend>

      <div role="radiogroup" aria-label="Cómo se consigue el cupón" className="grid gap-3 sm:grid-cols-2">
        {OPCIONES.map((opcion) => {
          const elegida = modo === opcion.modo;
          return (
            <button
              key={opcion.modo}
              type="button"
              role="radio"
              aria-checked={elegida}
              disabled={fijo && !elegida}
              onClick={() => elegir(opcion.modo)}
              className={cn(
                "flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors",
                elegida
                  ? "border-municipal-500 bg-municipal-50"
                  : "border-tinta-900/10 bg-white hover:border-municipal-300",
                fijo && !elegida && "cursor-not-allowed opacity-50",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2",
                  elegida ? "border-municipal-500" : "border-slate-300",
                )}
              >
                {elegida && <span className="size-2.5 rounded-full bg-municipal-500" />}
              </span>
              <span>
                <span className="block font-semibold text-tinta-900">{opcion.titulo}</span>
                <span className="mt-0.5 block text-sm leading-snug text-slate-600">{opcion.texto}</span>
              </span>
            </button>
          );
        })}
      </div>

      {modo === "regalo" ? (
        <input type="hidden" name="tucusPorCanje" value="" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,14rem)_1fr] lg:items-start">
          <Campo
            htmlFor="tucusPorCanje"
            etiqueta="Precio en Tucus"
            ayuda="Lo ven en su billetera los que ya tienen Tucus de tu local. Se descuentan cuando confirmás el canje en la caja."
            errores={errores}
            requerido
          >
            <Entrada
              name="tucusPorCanje"
              type="number"
              inputMode="numeric"
              min={1}
              max={TUCUS_POR_CANJE_MAXIMO}
              step={1}
              value={valor}
              onChange={(evento) => alCambiar(evento.target.value)}
              disabled={fijo}
              placeholder="Ej.: 150"
              required
            />
          </Campo>
          {!fijo && (
            <Migue cupon={cupon} conectado={migueConectado} alUsar={(tucus) => alCambiar(String(tucus))} />
          )}
        </div>
      )}
    </fieldset>
  );
}

const INICIAL: EstadoDeMigue = { estado: "inicial" };

/**
 * El recuadro de Migue. Manda lo que hay escrito en el formulario (sin
 * guardarlo) y muestra su sugerencia, con un botón para usarla.
 */
function Migue({
  cupon,
  conectado,
  alUsar,
}: {
  cupon: CuponParaMigue;
  conectado: boolean;
  alUsar: (tucus: number) => void;
}) {
  const [estado, consultar, pensando] = useActionState(consultarAMigue, INICIAL);
  const [valorEnPesos, setValorEnPesos] = useState("");

  function preguntar(): void {
    const datos = new FormData();
    datos.set("titulo", cupon.titulo);
    datos.set("detalle", cupon.detalle);
    datos.set("sello", cupon.sello);
    datos.set("condiciones", cupon.condiciones);
    datos.set("valorEnPesos", valorEnPesos);
    startTransition(() => consultar(datos));
  }

  return (
    <div className="rounded-2xl bg-[#F3F5F9] p-4">
      <div className="flex items-center gap-3">
        <Image
          src="/tucus/migue.webp"
          alt=""
          width={48}
          height={48}
          className="size-12 shrink-0 rounded-full object-cover ring-2 ring-white"
        />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-tinta-900">
            Migue te ayuda con el precio
            {!conectado && (
              <span className="rounded-full bg-acento-100 px-2 py-0.5 text-xs font-semibold text-tinta-900">
                Próximamente
              </span>
            )}
          </p>
          <p className="text-sm leading-snug text-slate-600">
            {conectado
              ? "Mira tu regla y cuántos Tucus tienen tus clientes, y te sugiere cuánto cobrar."
              : "Pronto te va a sugerir cuánto cobrar según tu regla y los Tucus de tus clientes."}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-40">
          <span className="text-sm font-medium text-tinta-900">¿Cuánto vale el beneficio? <span className="font-normal text-slate-500">(opcional)</span></span>
          <span className="mt-1.5 flex items-center rounded-xl border border-tinta-900/15 bg-white px-3 focus-within:border-municipal-500">
            <span aria-hidden="true" className="text-slate-500">$</span>
            <input
              value={valorEnPesos}
              onChange={(evento) => setValorEnPesos(evento.target.value)}
              inputMode="decimal"
              placeholder="12.500"
              disabled={!conectado}
              className="min-w-0 flex-1 bg-transparent px-2 py-2.5 outline-none disabled:cursor-not-allowed"
            />
          </span>
        </label>
        <button
          type="button"
          onClick={preguntar}
          disabled={!conectado || pensando}
          className="min-h-11 rounded-full bg-municipal-500 px-5 font-semibold text-white transition-colors hover:bg-municipal-600 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {pensando ? "Migue está pensando…" : "Pedirle un estimado"}
        </button>
      </div>

      <div aria-live="polite">
        {estado.estado === "error" && (
          <p className="mt-3 text-sm text-rose-700">{estado.mensaje}</p>
        )}
        {estado.estado === "listo" && (
          <div className="mt-4 rounded-xl bg-white p-4">
            <p className="text-sm text-slate-500">Migue sugiere</p>
            <p className="mt-1 text-3xl font-bold text-tinta-900 tabular-nums">
              {estado.estimado.tucus.toLocaleString("es-AR")} <span className="text-base font-semibold">Tucus</span>
            </p>
            <p className="text-sm text-slate-500">
              Entre {estado.estimado.minimo.toLocaleString("es-AR")} y {estado.estimado.maximo.toLocaleString("es-AR")} también está bien.
            </p>
            <p className="mt-3 leading-relaxed text-slate-700">{estado.estimado.explicacion}</p>
            <button
              type="button"
              onClick={() => alUsar(estado.estimado.tucus)}
              className="mt-3 min-h-11 rounded-full bg-acento-400 px-5 font-semibold text-tinta-950 transition-colors hover:bg-acento-300"
            >
              Usar {estado.estimado.tucus.toLocaleString("es-AR")} Tucus
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
