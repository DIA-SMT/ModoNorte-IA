"use client";

import { aceptarPostulacionDeLocal } from "@/actions/postulaciones";
import { ClaveGenerada, useAccionConClave } from "@/components/admin/cuentas";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { Campo, Entrada, Seleccion } from "@/components/ui/campo";
import { opcionesDe, PLANTAS } from "@/lib/etiquetas";
import { LARGOS_COMERCIO } from "@/lib/validations/comercio";

/**
 * Aceptar una postulación: el lugar que va a ocupar y, cuando sale bien, la
 * clave temporal de la cuenta recién creada.
 *
 * La página lo dibuja siempre en el mismo lugar, también cuando ya está
 * aceptada: la clave vive en el estado de este componente, y si se desmontara
 * al recargarse los datos se perdería antes de que alguien la copie.
 */
export function AceptarPostulacion({
  id,
  aceptada,
  planta,
  numeroLocal,
}: {
  id: string;
  aceptada: boolean;
  planta: string;
  numeroLocal: string;
}) {
  const { estado, enviando, generada, despachar, enviar, descartar } =
    useAccionConClave(aceptarPostulacionDeLocal);

  if (generada) {
    return (
      <ClaveGenerada
        generada={generada}
        titulo="Aceptada: ésta es la clave temporal"
        alDescartar={descartar}
      />
    );
  }
  if (aceptada) return null;

  const { errores } = estado;

  return (
    <form action={despachar} onSubmit={enviar} className="space-y-5">
      {estado.ok === false && estado.mensaje && (
        <Alerta tipo="error">{estado.mensaje}</Alerta>
      )}
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Campo
          htmlFor="planta"
          etiqueta="Planta"
          errores={errores?.planta}
          requerido
        >
          <Seleccion
            name="planta"
            opciones={opcionesDe(PLANTAS)}
            placeholder="Elegí la planta"
            defaultValue={planta}
            errores={errores?.planta}
            required
          />
        </Campo>
        <Campo
          htmlFor="numeroLocal"
          etiqueta="Número de local"
          ayuda="Como figura en el edificio: «12», «Isla 3»."
          errores={errores?.numeroLocal}
          requerido
        >
          <Entrada
            name="numeroLocal"
            defaultValue={numeroLocal}
            maxLength={LARGOS_COMERCIO.numeroLocal}
            errores={errores?.numeroLocal}
            required
          />
        </Campo>
      </div>
      <BotonEnvio enviando={enviando} textoEnviando="Creando la cuenta…">
        Aceptar y crear la cuenta
      </BotonEnvio>
    </form>
  );
}
