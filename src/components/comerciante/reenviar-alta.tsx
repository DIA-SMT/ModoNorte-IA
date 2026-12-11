"use client";

import { reenviarAlta } from "@/actions/comercio";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { useFormularioConEstado } from "@/lib/formulario-cliente";

/** El botón de «volver a enviar» de un alta rechazada, con su resultado. */
export function ReenviarAlta() {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(reenviarAlta);

  return (
    <form {...propsDeFormulario} className="space-y-4">
      <div ref={refDeMensaje} className="empty:hidden">
        {estado.ok === false && estado.mensaje && (
          <Alerta tipo="error">{estado.mensaje}</Alerta>
        )}
      </div>
      <BotonEnvio enviando={enviando} textoEnviando="Enviando…">
        Volver a enviar a revisión
      </BotonEnvio>
    </form>
  );
}
