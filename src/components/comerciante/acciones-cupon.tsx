"use client";

import { useActionState, type FormEvent } from "react";

import { borrarCupon, cambiarEstadoDelCupon } from "@/actions/cupones";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import type { VarianteBoton } from "@/components/ui/boton";
import { ESTADO_INICIAL } from "@/lib/form";

/** Un cambio de estado que el panel ofrece para un cupón. */
export interface AccionDeCupon {
  destino: "PUBLICADO" | "PAUSADO" | "FINALIZADO";
  texto: string;
  variante: VarianteBoton;
  /** Texto del `window.confirm`. Sólo para lo que no se deshace. */
  confirmacion?: string;
  /**
   * Si viene, la acción se muestra apagada con este motivo al lado. Es mejor
   * que esconderla: quien busca «Publicar» y no lo encuentra no sabe si falta
   * algo o si la pantalla está rota.
   */
  impedimento?: string;
}

interface Props {
  cuponId: string;
  acciones: AccionDeCupon[];
  /** `null` si no se puede borrar (se finaliza). */
  borrar: { confirmacion: string } | null;
}

function pedirConfirmacion(texto: string | undefined) {
  return (evento: FormEvent<HTMLFormElement>): void => {
    if (texto && !window.confirm(texto)) evento.preventDefault();
  };
}

/**
 * Los botones de estado de un cupón: publicar, pausar, reanudar, finalizar y
 * borrar.
 *
 * Cuáles aparecen lo decide la página con `src/lib/cupones-reglas.ts`, y la
 * acción lo vuelve a decidir al recibir el pedido: sacar un botón de la
 * pantalla no es lo que impide la operación.
 *
 * Cada botón es su propio formulario, así andan sin JavaScript y cada uno
 * muestra su estado de carga.
 */
export function AccionesDelCupon({ cuponId, acciones, borrar }: Props) {
  const [estado, cambiar] = useActionState(
    cambiarEstadoDelCupon,
    ESTADO_INICIAL,
  );
  const [estadoDeBorrado, borrarlo] = useActionState(
    borrarCupon,
    ESTADO_INICIAL,
  );

  // El último resultado que haya: el borrado, si falló, o el cambio de estado.
  const resultado = estadoDeBorrado.mensaje ? estadoDeBorrado : estado;
  const impedimentos = acciones.filter((accion) => accion.impedimento);

  return (
    <div className="space-y-4">
      {resultado.mensaje && (
        <Alerta tipo={resultado.ok ? "exito" : "error"}>
          {resultado.mensaje}
        </Alerta>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {acciones.map((accion) => (
          <form
            key={accion.destino}
            action={cambiar}
            onSubmit={pedirConfirmacion(accion.confirmacion)}
          >
            <input type="hidden" name="id" value={cuponId} />
            <input type="hidden" name="destino" value={accion.destino} />
            {accion.impedimento ? (
              <button
                type="submit"
                disabled
                aria-describedby={`impedimento-${accion.destino}`}
                className="inline-flex h-10 cursor-not-allowed items-center justify-center rounded-lg bg-slate-200 px-4 text-sm font-medium text-slate-500"
              >
                {accion.texto}
              </button>
            ) : (
              <BotonEnvio variante={accion.variante} textoEnviando="Un momento…">
                {accion.texto}
              </BotonEnvio>
            )}
          </form>
        ))}

        {borrar && (
          <form
            action={borrarlo}
            onSubmit={pedirConfirmacion(borrar.confirmacion)}
          >
            <input type="hidden" name="id" value={cuponId} />
            <BotonEnvio variante="fantasma" textoEnviando="Borrando…">
              Borrar
            </BotonEnvio>
          </form>
        )}
      </div>

      {impedimentos.map((accion) => (
        <p
          key={accion.destino}
          id={`impedimento-${accion.destino}`}
          className="text-sm leading-relaxed text-slate-600"
        >
          {accion.impedimento}
        </p>
      ))}
    </div>
  );
}
