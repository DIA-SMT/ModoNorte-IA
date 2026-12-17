"use client";

import { useState, type ChangeEvent } from "react";

import { crearCupon, guardarCupon } from "@/actions/cupones";
import { PrecioDelCupon } from "@/components/comerciante/precio-del-cupon";
import { TarjetaCupon } from "@/components/plataforma/tarjeta-cupon";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { AreaTexto, Campo, Entrada } from "@/components/ui/campo";
import type { ComercioEnTarjeta } from "@/lib/consultas-publicas";
import type { MotivoDeBloqueo } from "@/lib/cupones-reglas";
import { desdeFechaHoraLocal } from "@/lib/fechas";
import { useFormularioConEstado } from "@/lib/formulario-cliente";
import {
  CUPO_MAXIMO,
  LARGOS_CUPON,
  LIMITE_POR_PERSONA_MAXIMO,
} from "@/lib/validations/cupon";

/** Los campos del formulario, como texto: lo que hay en cada control. */
export interface ValoresDeCupon {
  titulo: string;
  detalle: string;
  sello: string;
  condiciones: string;
  /** `datetime-local`, en hora de Tucumán. Ver `aFechaHoraLocal`. */
  vigenteDesde: string;
  vigenteHasta: string;
  diasYHorarios: string;
  /** Vacío = sin tope. */
  cupoTotal: string;
  limitePorUsuario: string;
  /** Vacío = de regalo. */
  tucusPorCanje: string;
}

interface Props {
  /** Sin id, el formulario crea; con id, guarda los cambios de ese cupón. */
  cuponId?: string;
  iniciales: ValoresDeCupon;
  canjesRealizados?: number;
  /** Los campos que ya no se pueden cambiar (`camposBloqueados`). */
  bloqueados?: readonly string[];
  /** Por qué quedaron fijos: cambia el cartel que lo explica. */
  motivoDeBloqueo?: MotivoDeBloqueo;
  /** Si viene, el cupón no se puede editar: es el motivo. */
  soloLectura?: string;
  /** El local, para la vista previa. */
  comercio: ComercioEnTarjeta;
  /** El instante del render en el servidor, para que la vista previa diga lo
   *  mismo en el servidor y en el navegador. */
  ahoraIso: string;
  /** Si Migue puede responder (el servidor tiene la clave de la API). */
  migueConectado?: boolean;
}

/**
 * Crear o editar un cupón, con la vista previa al lado.
 *
 * Los campos son controlados porque la vista previa los lee mientras se
 * escribe: es la misma `TarjetaCupon` de `/beneficios`, así que lo que se ve
 * acá es lo que va a ver el vecino y no un dibujo parecido.
 *
 * Esto es sólo comodidad. Todo lo que el formulario impide —campos fijos, cupo
 * mínimo, fechas— lo vuelve a decidir la acción en el servidor.
 */
export function FormularioCupon({
  cuponId,
  iniciales,
  canjesRealizados = 0,
  bloqueados = [],
  motivoDeBloqueo = null,
  soloLectura,
  comercio,
  ahoraIso,
  migueConectado = false,
}: Props) {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(cuponId ? guardarCupon : crearCupon);
  const [valores, setValores] = useState(iniciales);

  const errores = estado.errores;
  const ahora = new Date(ahoraIso);
  const hayFijos = bloqueados.length > 0;

  function alEscribir(
    evento: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ): void {
    const { name, value } = evento.target;
    setValores((anteriores) => ({ ...anteriores, [name]: value }));
  }

  /** Lo que comparten todos los controles. */
  function control(nombre: keyof ValoresDeCupon) {
    return {
      name: nombre,
      value: valores[nombre],
      onChange: alEscribir,
      errores: errores?.[nombre],
      disabled: Boolean(soloLectura) || bloqueados.includes(nombre),
    };
  }

  const cupo = Number.parseInt(valores.cupoTotal, 10);
  const precio = Number.parseInt(valores.tucusPorCanje, 10);
  const limite = Number.parseInt(valores.limitePorUsuario, 10);

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-start lg:gap-10">
      <form
        {...propsDeFormulario}
        noValidate
        className="min-w-0 space-y-8 rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-8"
      >
        {cuponId && <input type="hidden" name="id" value={cuponId} />}

        <div ref={refDeMensaje} className="empty:hidden">
          {estado.mensaje && (
            <Alerta tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Alerta>
          )}
        </div>

        {soloLectura && <Alerta tipo="info">{soloLectura}</Alerta>}

        {!soloLectura && hayFijos && motivoDeBloqueo !== "codigos-vigentes" && (
          <Alerta tipo="info" titulo="Este cupón ya tiene canjes">
            Por eso el título, el detalle, el sello y el precio quedan como están: quien
            ya lo obtuvo tiene que seguir encontrando lo mismo. Sí podés
            extender la vigencia, subir el cupo, cambiar las condiciones,
            pausarlo o finalizarlo.
          </Alerta>
        )}

        {!soloLectura && hayFijos && motivoDeBloqueo === "codigos-vigentes" && (
          <Alerta tipo="info" titulo="Hay vecinos con este cupón en la mano">
            Alguien lo pidió hace unos minutos y todavía puede mostrarlo en tu
            mostrador. Hasta que ese código se use o venza —duran 10 minutos—,
            el título, el detalle, el sello y el precio quedan como están. Lo demás lo
            podés cambiar ahora; para lo otro, recargá esta página en un rato.
          </Alerta>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <Campo
            htmlFor="titulo"
            etiqueta="Título"
            ayuda="Lo primero que se lee: «Pizza de parado, como antes»."
            errores={errores?.titulo}
            requerido
            className="sm:col-span-2"
          >
            <Entrada
              {...control("titulo")}
              maxLength={LARGOS_CUPON.titulo}
              required
            />
          </Campo>

          <Campo
            htmlFor="detalle"
            etiqueta="Detalle"
            ayuda="En una o dos líneas, de qué se trata."
            errores={errores?.detalle}
            requerido
            className="sm:col-span-2"
          >
            <AreaTexto
              {...control("detalle")}
              rows={3}
              maxLength={LARGOS_CUPON.detalle}
              required
            />
          </Campo>

          <Campo
            htmlFor="sello"
            etiqueta="Sello"
            ayuda={`El texto del círculo amarillo: «2×1», «20 %». Hasta ${LARGOS_CUPON.sello} caracteres.`}
            errores={errores?.sello}
            requerido
          >
            <Entrada
              {...control("sello")}
              maxLength={LARGOS_CUPON.sello}
              required
            />
          </Campo>

          <Campo
            htmlFor="diasYHorarios"
            etiqueta="Días y horarios"
            ayuda="Opcional. «Lunes a jueves, de 15 a 18 h»."
            errores={errores?.diasYHorarios}
          >
            <Entrada
              {...control("diasYHorarios")}
              maxLength={LARGOS_CUPON.diasYHorarios}
            />
          </Campo>

          <Campo
            htmlFor="vigenteDesde"
            etiqueta="Vigente desde"
            ayuda="Día y hora en que empieza a valer."
            errores={errores?.vigenteDesde}
            requerido
          >
            <Entrada
              {...control("vigenteDesde")}
              type="datetime-local"
              className="min-w-0"
              required
            />
          </Campo>

          <Campo
            htmlFor="vigenteHasta"
            etiqueta="Vigente hasta"
            ayuda="Día y hora en que deja de valer. Para «todo el día», 23:59."
            errores={errores?.vigenteHasta}
            requerido
          >
            <Entrada
              {...control("vigenteHasta")}
              type="datetime-local"
              className="min-w-0"
              required
            />
          </Campo>

          <Campo
            htmlFor="cupoTotal"
            etiqueta="Cupo total"
            ayuda={
              canjesRealizados > 0
                ? `Vacío = sin tope. Ya se canjearon ${canjesRealizados}: no puede ser menor.`
                : "Cuántos canjes admite en total. Vacío = sin tope."
            }
            errores={errores?.cupoTotal}
          >
            <Entrada
              {...control("cupoTotal")}
              type="number"
              inputMode="numeric"
              min={Math.max(1, canjesRealizados)}
              max={CUPO_MAXIMO}
              step={1}
              placeholder="Sin tope"
            />
          </Campo>

          <Campo
            htmlFor="limitePorUsuario"
            etiqueta="Límite por persona"
            ayuda={`Cuántas veces lo puede usar una misma persona (1 a ${LIMITE_POR_PERSONA_MAXIMO}).`}
            errores={errores?.limitePorUsuario}
            requerido
          >
            <Entrada
              {...control("limitePorUsuario")}
              type="number"
              inputMode="numeric"
              min={1}
              max={LIMITE_POR_PERSONA_MAXIMO}
              step={1}
              required
            />
          </Campo>

          <PrecioDelCupon
            valor={valores.tucusPorCanje}
            alCambiar={(tucusPorCanje) =>
              setValores((anteriores) => ({ ...anteriores, tucusPorCanje }))
            }
            errores={errores?.tucusPorCanje}
            fijo={Boolean(soloLectura) || bloqueados.includes("tucusPorCanje")}
            cupon={valores}
            migueConectado={migueConectado}
          />

          <Campo
            htmlFor="condiciones"
            etiqueta="Condiciones"
            ayuda="Opcional. Lo que haya que aclarar: productos incluidos, medios de pago, si se combina con otras promociones."
            errores={errores?.condiciones}
            className="sm:col-span-2"
          >
            <AreaTexto
              {...control("condiciones")}
              rows={4}
              maxLength={LARGOS_CUPON.condiciones}
            />
          </Campo>
        </div>

        {!soloLectura && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <BotonEnvio tamanio="lg" enviando={enviando}>
              {cuponId ? "Guardar cambios" : "Guardar borrador"}
            </BotonEnvio>
            {!cuponId && (
              <p className="text-sm text-slate-500">
                Se guarda sin publicar. Lo publicás en el paso siguiente.
              </p>
            )}
          </div>
        )}
      </form>

      <aside
        aria-label="Vista previa"
        className="min-w-0 lg:sticky lg:top-28"
      >
        <p className="volanta mb-4 text-slate-500">Así lo ve el vecino</p>
        {/* `inert`: es una muestra. El título de la tarjeta es un enlace al
            detalle público, y acá no tiene que poder seguirse ni tomar foco. */}
        <div inert>
          <TarjetaCupon
            ahora={ahora}
            comercio={comercio}
            className="h-auto min-h-72"
            cupon={{
              id: cuponId ?? "vista-previa",
              titulo: valores.titulo.trim() || "El título de tu cupón",
              detalle:
                valores.detalle.trim() || "Contá en una línea de qué se trata.",
              sello: valores.sello.trim() || "—",
              condiciones: valores.condiciones.trim() || null,
              vigenteDesde: desdeFechaHoraLocal(valores.vigenteDesde) ?? ahora,
              vigenteHasta: desdeFechaHoraLocal(valores.vigenteHasta) ?? ahora,
              diasYHorarios: valores.diasYHorarios.trim() || null,
              cupoTotal: Number.isFinite(cupo) && cupo > 0 ? cupo : null,
              limitePorUsuario: Number.isFinite(limite) ? limite : 1,
              estado: "PUBLICADO",
              pausadoPorAdmin: false,
              canjesRealizados,
              tucusPorCanje: Number.isFinite(precio) && precio > 0 ? precio : null,
            }}
          />
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-500">
          Es la misma tarjeta que aparece en Beneficios. El aviso de «Quedan…»
          sale solo cuando quedan pocos cupos.
        </p>
      </aside>
    </div>
  );
}
