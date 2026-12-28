"use client";

import type { Rubro } from "@prisma/client";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";

import { redactarDescripcion } from "@/actions/descripcion-ia";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import {
  AreaTexto,
  BORDE_NORMAL,
  Campo,
  ESTILO_CONTROL,
} from "@/components/ui/campo";
import { cn } from "@/lib/cn";
import { RUBROS } from "@/lib/etiquetas";
import {
  alcanzaParaPulir,
  MAXIMO_RESPUESTA,
  PREGUNTAS_POR_RUBRO,
} from "@/lib/redaccion";
import { LARGOS_COMERCIO } from "@/lib/validations/comercio";

/**
 * La descripción del local, con la ayuda para escribirla.
 *
 * Vive adentro del formulario del alta o de la ficha, así que no tiene un
 * `<form>` propio: los botones son `type="button"` y las respuestas no llevan
 * `name`, para no viajar con el resto.
 *
 * La propuesta nunca pisa el texto sola. Hay que aceptarla, y después se puede
 * volver a lo que había: lo que se reemplaza lo escribió la persona.
 *
 * El campo es no controlado, como los demás de la ficha: el texto aceptado se
 * escribe en el `<textarea>` directamente.
 */
export function CampoDescripcion({
  valor,
  etiqueta,
  errores,
  conAyuda,
}: {
  valor: string;
  etiqueta: ReactNode;
  errores?: string[];
  /** Sin la IA configurada no se ofrece el botón. */
  conAyuda: boolean;
}) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const [pendiente, iniciar] = useTransition();

  const [largo, setLargo] = useState(valor.length);
  const [alcanza, setAlcanza] = useState(alcanzaParaPulir(valor));
  const [rubro, setRubro] = useState<Rubro | null>(null);
  const [respuestas, setRespuestas] = useState<string[]>([]);
  const [propuesta, setPropuesta] = useState<string | null>(null);
  const [previo, setPrevio] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preguntando = rubro !== null && propuesta === null;

  function escribir(texto: string): void {
    if (!campo.current) return;
    campo.current.value = texto;
    medir(texto);
  }

  function medir(texto: string): void {
    setLargo(texto.length);
    setAlcanza(alcanzaParaPulir(texto));
  }

  /** El nombre y el rubro, de los otros campos del mismo formulario. */
  function local(): { nombre: string; rubro: Rubro } | null {
    const formulario = campo.current?.form;
    if (!formulario) return null;
    const datos = new FormData(formulario);
    const nombre = String(datos.get("nombre") ?? "").trim();
    const elegido = String(datos.get("rubro") ?? "");
    return nombre.length >= 2 && elegido in RUBROS
      ? { nombre, rubro: elegido as Rubro }
      : null;
  }

  function empezar(): void {
    setError(null);
    const datos = local();
    if (!datos) {
      setError("Completá primero el nombre y el rubro, así sabemos de qué escribir.");
      return;
    }
    if (alcanzaParaPulir(campo.current?.value ?? "")) {
      pedir([]);
      return;
    }
    setRespuestas(PREGUNTAS_POR_RUBRO[datos.rubro].map(() => ""));
    setRubro(datos.rubro);
  }

  function pedir(contestadas: string[]): void {
    const datos = local();
    if (!datos) return;
    setError(null);
    iniciar(async () => {
      const estado = await redactarDescripcion({
        ...datos,
        // Las respuestas son de las preguntas que se mostraron, aunque
        // entretanto haya cambiado el rubro.
        rubro: rubro ?? datos.rubro,
        descripcion: campo.current?.value ?? "",
        respuestas: contestadas,
      });
      if (estado.ok) setPropuesta(estado.sugerencia);
      else setError(estado.mensaje);
    });
  }

  function cerrar(): void {
    setRubro(null);
    setPropuesta(null);
    setError(null);
  }

  return (
    <div className="space-y-3 sm:col-span-2">
      <Campo
        htmlFor="descripcion"
        etiqueta={etiqueta}
        ayuda={`Qué vendés o qué hacés, en pocas líneas. ${largo} de ${LARGOS_COMERCIO.descripcion} caracteres.`}
        errores={errores}
        requerido
      >
        <AreaTexto
          ref={campo}
          name="descripcion"
          defaultValue={valor}
          onChange={(evento) => medir(evento.target.value)}
          maxLength={LARGOS_COMERCIO.descripcion}
          rows={4}
          errores={errores}
          required
        />
      </Campo>

      {conAyuda && !preguntando && propuesta === null && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Boton
            type="button"
            variante="contorno"
            className="h-11"
            onClick={empezar}
            disabled={pendiente}
          >
            {pendiente
              ? "Escribiendo…"
              : alcanza
                ? "Mejorar la redacción"
                : "Ayudame a escribirla"}
          </Boton>
          {previo !== null ? (
            <button
              type="button"
              onClick={() => {
                escribir(previo);
                setPrevio(null);
              }}
              className="min-h-11 text-sm font-semibold text-municipal-600 underline underline-offset-4"
            >
              Volver a lo que tenía
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              {alcanza
                ? "Con IA, sin agregar nada que no hayas escrito."
                : "Contestás unas preguntas cortas y armamos el texto con IA."}
            </span>
          )}
        </div>
      )}

      {preguntando && (
        <div className="space-y-4 rounded-2xl border border-municipal-200 bg-municipal-50/50 p-4">
          <p className="text-sm text-slate-700">
            Contestá lo que quieras; con una alcanza. El texto sale sólo de lo
            que pongas acá.
          </p>
          {PREGUNTAS_POR_RUBRO[rubro].map((pregunta, i) => (
            <div key={pregunta} className="space-y-1.5">
              <label
                htmlFor={`${id}-${i}`}
                className="block text-sm font-medium text-slate-800"
              >
                {pregunta}
              </label>
              <textarea
                id={`${id}-${i}`}
                rows={2}
                maxLength={MAXIMO_RESPUESTA}
                value={respuestas[i] ?? ""}
                onChange={(evento) =>
                  setRespuestas(
                    respuestas.map((r, j) =>
                      j === i ? evento.target.value : r,
                    ),
                  )
                }
                disabled={pendiente}
                className={cn(ESTILO_CONTROL, BORDE_NORMAL, "resize-y")}
              />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Boton
              type="button"
              className="h-11"
              onClick={() => pedir(respuestas)}
              disabled={pendiente || respuestas.every((r) => !r.trim())}
            >
              {pendiente ? "Escribiendo…" : "Armar el texto"}
            </Boton>
            <Boton
              type="button"
              variante="fantasma"
              className="h-11"
              onClick={cerrar}
              disabled={pendiente}
            >
              Cancelar
            </Boton>
          </div>
        </div>
      )}

      {propuesta !== null && (
        <div
          aria-live="polite"
          className="space-y-3 rounded-2xl border border-municipal-200 bg-municipal-50/50 p-4"
        >
          <p className="text-sm font-semibold text-slate-800">
            Una propuesta, escrita con IA
          </p>
          <p className="rounded-xl bg-white p-3 text-sm leading-relaxed whitespace-pre-line text-slate-800">
            {propuesta}
          </p>
          <p className="text-xs text-slate-500">
            Leela antes de usarla: tiene que ser todo cierto. Después la podés
            corregir.
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton
              type="button"
              className="h-11"
              onClick={() => {
                setPrevio(campo.current?.value ?? "");
                escribir(propuesta);
                cerrar();
              }}
              disabled={pendiente}
            >
              Usar este texto
            </Boton>
            <Boton
              type="button"
              variante="contorno"
              className="h-11"
              onClick={() => pedir(respuestas)}
              disabled={pendiente}
            >
              {pendiente ? "Escribiendo…" : "Probar otro"}
            </Boton>
            <Boton
              type="button"
              variante="fantasma"
              className="h-11"
              onClick={cerrar}
              disabled={pendiente}
            >
              Descartar
            </Boton>
          </div>
        </div>
      )}

      {error && <Alerta tipo="error">{error}</Alerta>}
    </div>
  );
}
