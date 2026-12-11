"use client";

import { useEffect, useRef } from "react";

import { guardarFichaDelLocal } from "@/actions/comercio";
import {
  CamposDeFicha,
  type ValoresDeFicha,
} from "@/components/comerciante/campos-de-ficha";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { Casilla } from "@/components/ui/campo";
import { useFormularioConEstado } from "@/lib/formulario-cliente";

/**
 * «Mi local»: la ficha, con lo que ya está guardado.
 *
 * Al guardar bien el formulario se reinicia (`reset`): para entonces los
 * valores por defecto ya son los recién guardados —la página se volvió a
 * pedir—, así que lo que se ve es lo que quedó en la base, con el formato que
 * le dio el servidor. De paso se sueltan los archivos elegidos y las casillas
 * de «quitar»: si quedaran puestos, el próximo «Guardar» volvería a subir la
 * misma foto.
 */
export function FormularioFicha({ valores }: { valores: ValoresDeFicha }) {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(guardarFichaDelLocal);
  const formulario = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado.ok) formulario.current?.reset();
  }, [estado]);

  return (
    <form
      ref={formulario}
      {...propsDeFormulario}
      className="space-y-10"
      noValidate
    >
      <div ref={refDeMensaje} className="empty:hidden">
        {estado.mensaje && (
          <Alerta tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Alerta>
        )}
      </div>

      <CamposDeFicha valores={valores} errores={estado.errores}>
        {valores.logoUrl ? (
          <Casilla
            name="quitarLogo"
            etiqueta="Quitar el logo"
            ayuda="El local queda con la inicial de su nombre."
          />
        ) : (
          <span className="hidden sm:block" />
        )}
        {valores.portadaUrl && (
          <Casilla
            name="quitarPortada"
            etiqueta="Quitar la foto de portada"
            ayuda="La página del local queda sin foto arriba."
          />
        )}
      </CamposDeFicha>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <BotonEnvio tamanio="lg" enviando={enviando}>
          Guardar cambios
        </BotonEnvio>
      </div>
    </form>
  );
}
