"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type FormEvent,
  type RefObject,
} from "react";

import { ESTADO_INICIAL, type EstadoFormulario } from "@/lib/form";

type Accion = (
  estado: EstadoFormulario,
  datos: FormData,
) => Promise<EstadoFormulario>;

/**
 * `useActionState` para formularios largos, sin que se vacíen al fallar.
 *
 * Desde React 19, un `<form action={…}>` **reinicia sus campos** cuando la
 * acción termina, también si terminó con un error de validación. En el ingreso
 * son dos campos y no importa; en el alta de un local son quince, y perderlos
 * por un CUIT mal tipeado es la forma más rápida de que alguien abandone.
 *
 * El reinicio lo hace React sólo cuando es él quien despacha el envío. Acá el
 * envío se frena (`preventDefault`) y la acción se despacha a mano con los
 * mismos datos, así los campos quedan como estaban. `action` se deja puesto
 * igual: sin JavaScript no hay `onSubmit`, y el formulario se envía como
 * siempre.
 *
 * Devuelve además una referencia para el cartel de resultado, al que se lleva
 * la vista después de cada envío: en un formulario largo el botón está abajo y
 * el mensaje arriba, y sin eso parece que no pasó nada.
 */
export function useFormularioConEstado(accion: Accion): {
  estado: EstadoFormulario;
  enviando: boolean;
  propsDeFormulario: {
    action: (datos: FormData) => void;
    onSubmit: (evento: FormEvent<HTMLFormElement>) => void;
  };
  refDeMensaje: RefObject<HTMLDivElement | null>;
} {
  const [estado, despachar, enviando] = useActionState(accion, ESTADO_INICIAL);
  const refDeMensaje = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (estado === ESTADO_INICIAL) return;
    refDeMensaje.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [estado]);

  function onSubmit(evento: FormEvent<HTMLFormElement>): void {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    startTransition(() => despachar(datos));
  }

  return {
    estado,
    enviando,
    propsDeFormulario: { action: despachar, onSubmit },
    refDeMensaje,
  };
}
