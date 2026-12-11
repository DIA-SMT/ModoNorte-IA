"use client";

import { pedirAltaDeComercio } from "@/actions/comercio";
import {
  CamposDeFicha,
  FICHA_VACIA,
} from "@/components/comerciante/campos-de-ficha";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { useFormularioConEstado } from "@/lib/formulario-cliente";

/**
 * El formulario del alta de un local.
 *
 * Si sale bien no vuelve acá: la acción redirige al panel. Lo único que este
 * componente muestra, además de los campos, son los errores.
 */
export function FormularioAlta() {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(pedirAltaDeComercio);

  const errorDeCondiciones = estado.errores?.aceptaCondiciones;

  return (
    <form {...propsDeFormulario} className="space-y-10" noValidate>
      <div ref={refDeMensaje} className="empty:hidden">
        {estado.ok === false && estado.mensaje && (
          <Alerta tipo="error">{estado.mensaje}</Alerta>
        )}
      </div>

      <CamposDeFicha valores={FICHA_VACIA} errores={estado.errores} />

      <fieldset className="min-w-0 rounded-2xl border border-tinta-900/10 bg-papel-50 p-5 sm:p-6">
        <legend className="titulo float-left w-full text-2xl text-tinta-900">
          Condiciones de adhesión
        </legend>
        <ul className="clear-both list-disc space-y-2 pt-4 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            La Municipalidad revisa los datos antes de publicar el local. Hasta
            que lo apruebe, no aparece en el directorio.
          </li>
          <li>
            Cada local decide y financia sus propios beneficios: los cupos, los
            topes, la vigencia y las condiciones los ponés vos.
          </li>
          <li>
            Podés pedir la baja de tu local cuando quieras, y dejar de publicar
            beneficios en cualquier momento.
          </li>
        </ul>

        <div className="mt-5 flex gap-3">
          <input
            type="checkbox"
            id="aceptaCondiciones"
            name="aceptaCondiciones"
            required
            aria-invalid={errorDeCondiciones ? true : undefined}
            aria-describedby={
              errorDeCondiciones ? "aceptaCondiciones-error" : undefined
            }
            className="mt-0.5 size-5 shrink-0 rounded border-slate-400 accent-municipal-500"
          />
          <div className="min-w-0">
            <label
              htmlFor="aceptaCondiciones"
              className="block text-sm font-medium text-tinta-900"
            >
              Leí y acepto las condiciones de adhesión.
              <span className="ml-0.5 text-red-600" aria-hidden="true">
                *
              </span>
            </label>
            {errorDeCondiciones && (
              <p
                id="aceptaCondiciones-error"
                className="mt-1 text-xs font-medium text-red-600"
              >
                {errorDeCondiciones.join(" ")}
              </p>
            )}
          </div>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <BotonEnvio tamanio="lg" enviando={enviando} textoEnviando="Enviando…">
          Enviar el alta
        </BotonEnvio>
        <p className="text-sm text-slate-500">
          Después vas a poder corregir cualquier dato desde tu panel.
        </p>
      </div>
    </form>
  );
}
