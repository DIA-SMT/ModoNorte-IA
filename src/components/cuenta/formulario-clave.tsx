"use client";

import { cambiarClave } from "@/actions/cuenta";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { Campo, Entrada } from "@/components/ui/campo";
import { CLAVE_MAXIMA, CLAVE_MINIMA, REGLAS_DE_CLAVE } from "@/lib/claves";
import { useFormularioConEstado } from "@/lib/formulario-cliente";

/**
 * El cambio de contraseña.
 *
 * Las reglas van escritas arriba de los campos, antes de que nadie se
 * equivoque, y los campos las repiten con `minLength`/`maxLength` para que el
 * navegador avise sin hacer un viaje. El servidor valida todo de nuevo, que es
 * lo que cuenta.
 *
 * `autoComplete` distingue la actual de la nueva: es lo que le permite al
 * gestor de contraseñas del navegador ofrecer una y guardar la otra.
 *
 * Con `useFormularioConEstado`: si algo falla, lo escrito queda como estaba.
 */
export function FormularioClave({
  volverA,
  temporal,
}: {
  /** A dónde seguir después del cambio. Lo valida la acción. */
  volverA: string;
  /** La clave actual es la que entregó la Municipalidad. */
  temporal: boolean;
}) {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(cambiarClave);
  const errores = estado.errores;
  const hayErroresDeCampo = Boolean(errores && Object.keys(errores).length > 0);

  return (
    <form {...propsDeFormulario} className="space-y-5">
      <input type="hidden" name="volverA" value={volverA} />

      <div className="rounded-2xl border border-municipal-200 bg-municipal-50 px-5 py-4 text-sm text-municipal-900">
        <p className="font-semibold">Cómo tiene que ser la contraseña nueva</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
          {REGLAS_DE_CLAVE.map((regla) => (
            <li key={regla}>{regla}</li>
          ))}
        </ul>
      </div>

      <div ref={refDeMensaje} className="empty:hidden">
        {estado.ok === false && estado.mensaje && (
          <Alerta tipo="error">
            {estado.mensaje}
            {hayErroresDeCampo && " Revisá lo marcado."}
          </Alerta>
        )}
      </div>

      <Campo
        htmlFor="actual"
        etiqueta={temporal ? "Clave temporal" : "Contraseña actual"}
        ayuda={
          temporal
            ? "La que te dio la Municipalidad: 12 letras y números, sin espacios."
            : undefined
        }
        errores={errores?.actual}
        requerido
      >
        <Entrada
          name="actual"
          type="password"
          autoComplete="current-password"
          maxLength={CLAVE_MAXIMA}
          errores={errores?.actual}
          required
        />
      </Campo>

      <Campo
        htmlFor="nueva"
        etiqueta="Contraseña nueva"
        ayuda={`Al menos ${CLAVE_MINIMA} caracteres.`}
        errores={errores?.nueva}
        requerido
      >
        <Entrada
          name="nueva"
          type="password"
          autoComplete="new-password"
          minLength={CLAVE_MINIMA}
          maxLength={CLAVE_MAXIMA}
          errores={errores?.nueva}
          required
        />
      </Campo>

      <Campo
        htmlFor="repetida"
        etiqueta="Repetí la contraseña nueva"
        ayuda="Para estar seguros de que quedó escrita como querías."
        errores={errores?.repetida}
        requerido
      >
        <Entrada
          name="repetida"
          type="password"
          autoComplete="new-password"
          minLength={CLAVE_MINIMA}
          maxLength={CLAVE_MAXIMA}
          errores={errores?.repetida}
          required
        />
      </Campo>

      <div className="space-y-3 pt-1">
        <BotonEnvio enviando={enviando} textoEnviando="Guardando…">
          Guardar la contraseña nueva
        </BotonEnvio>
        <p className="text-sm leading-relaxed text-slate-600">
          Al guardarla se cierran las sesiones que tengas abiertas en otros
          dispositivos. En éste seguís adentro.
        </p>
      </div>
    </form>
  );
}
