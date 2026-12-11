"use client";

import { useId, type FormEvent, type ReactNode } from "react";

import { Alerta } from "@/components/ui/alerta";
import { estilosBoton, type VarianteBoton } from "@/components/ui/boton";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO } from "@/lib/admin-reglas";
import { cn } from "@/lib/cn";
import type { EstadoFormulario } from "@/lib/form";
import { useFormularioConEstado } from "@/lib/formulario-cliente";

/**
 * Los dos formularios con que el panel municipal toma una decisión.
 *
 * Las acciones llegan por props desde la página (de servidor), que es la que
 * sabe cuáles corresponden al estado de cada comercio o cupón. Sacar un botón
 * de la pantalla no es lo que impide la operación: la acción vuelve a
 * verificar el rol y el estado.
 *
 * Los dos andan sin JavaScript: son formularios comunes. Con JavaScript suman
 * la pregunta de confirmación y conservan lo escrito si la validación falla.
 */

type Accion = (
  estado: EstadoFormulario,
  datos: FormData,
) => Promise<EstadoFormulario>;

/** El envío del formulario, con la pregunta de confirmación por delante. */
function conConfirmacion(
  confirmacion: string | undefined,
  enviar: (evento: FormEvent<HTMLFormElement>) => void,
) {
  return (evento: FormEvent<HTMLFormElement>): void => {
    if (confirmacion && !window.confirm(confirmacion)) {
      evento.preventDefault();
      return;
    }
    enviar(evento);
  };
}

interface PropsComunes {
  accion: Accion;
  /** Campos ocultos: el id y lo que la acción necesite. */
  campos: Record<string, string>;
  /** Texto del `window.confirm`. */
  confirmacion?: string;
  variante?: VarianteBoton;
  children: ReactNode;
}

/**
 * Un botón que decide sin pedir nada más: aprobar, reabrir, levantar una
 * pausa. Si la acción no se pudo aplicar, el motivo aparece debajo.
 */
export function AccionDirecta({
  accion,
  campos,
  confirmacion,
  variante = "primario",
  children,
}: PropsComunes) {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(accion);

  return (
    <form
      action={propsDeFormulario.action}
      onSubmit={conConfirmacion(confirmacion, propsDeFormulario.onSubmit)}
      className="space-y-3"
    >
      {Object.entries(campos).map(([nombre, valor]) => (
        <input key={nombre} type="hidden" name={nombre} value={valor} />
      ))}
      <BotonEnvio
        variante={variante}
        enviando={enviando}
        textoEnviando="Un momento…"
      >
        {children}
      </BotonEnvio>
      <div ref={refDeMensaje} className="empty:hidden">
        {estado.mensaje && !estado.ok && (
          <Alerta tipo="error">{estado.mensaje}</Alerta>
        )}
      </div>
    </form>
  );
}

interface PropsConMotivo extends PropsComunes {
  /** La pregunta sobre el motivo: «¿Por qué se rechaza el alta?». */
  etiqueta: string;
  /** A quién le llega y para qué. */
  ayuda: string;
  /** El texto del botón que finalmente envía. */
  textoDeEnvio: string;
}

/**
 * Una decisión que le saca algo al comerciante —rechazar, suspender, pausar— y
 * por eso pide un motivo.
 *
 * Es un `<details>`: el botón abre el formulario en el lugar, sin diálogo ni
 * otra página, y anda con teclado y sin JavaScript porque es del navegador. El
 * motivo se valida acá con los atributos del campo —para no hacer un viaje por
 * un texto de tres letras— y de nuevo en el servidor, que es el que cuenta.
 */
export function AccionConMotivo({
  accion,
  campos,
  confirmacion,
  variante = "peligro",
  etiqueta,
  ayuda,
  textoDeEnvio,
  children,
}: PropsConMotivo) {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(accion);
  // Hay varios de estos por página (uno por cupón): cada campo necesita un id
  // propio para que su etiqueta y su error apunten al correcto.
  const id = `motivo-${useId()}`;
  const errores = estado.errores?.motivo;

  return (
    // Si la acción devolvió un error se muestra abierto: sin JavaScript la
    // página se vuelve a dibujar entera, y cerrado el error no se vería.
    <details open={Boolean(estado.mensaje) || undefined} className="group">
      <summary
        className={cn(
          estilosBoton(variante === "peligro" ? "contorno" : variante, "md"),
          "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
        )}
      >
        {children}
      </summary>

      <form
        action={propsDeFormulario.action}
        onSubmit={conConfirmacion(confirmacion, propsDeFormulario.onSubmit)}
        className="mt-3 max-w-xl space-y-4 rounded-2xl border border-tinta-900/10 bg-white p-4 sm:p-5"
      >
        {Object.entries(campos).map(([nombre, valor]) => (
          <input key={nombre} type="hidden" name={nombre} value={valor} />
        ))}

        <div ref={refDeMensaje} className="empty:hidden">
          {estado.mensaje && !estado.ok && !errores && (
            <Alerta tipo="error">{estado.mensaje}</Alerta>
          )}
        </div>

        <Campo htmlFor={id} etiqueta={etiqueta} ayuda={ayuda} errores={errores} requerido>
          <AreaTexto
            id={id}
            name="motivo"
            rows={3}
            required
            minLength={MOTIVO_MINIMO}
            maxLength={MOTIVO_MAXIMO}
            errores={errores}
            aria-describedby={errores?.length ? `${id}-error` : `${id}-ayuda`}
          />
        </Campo>

        <BotonEnvio
          variante={variante}
          enviando={enviando}
          textoEnviando="Un momento…"
        >
          {textoDeEnvio}
        </BotonEnvio>
      </form>
    </details>
  );
}
