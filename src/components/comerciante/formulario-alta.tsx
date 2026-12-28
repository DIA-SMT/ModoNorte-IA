"use client";

import { pedirAltaDeComercio } from "@/actions/comercio";
import { CampoDescripcion } from "@/components/comerciante/campo-descripcion";
import {
  CamposDeContacto,
  CamposDeIdentidad,
  CampoWhatsapp,
  FICHA_VACIA,
  Marca,
  Seccion,
} from "@/components/comerciante/campos-de-ficha";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { Campo, Entrada } from "@/components/ui/campo";
import { useFormularioConEstado } from "@/lib/formulario-cliente";
import { LARGOS_COMERCIO } from "@/lib/validations/comercio";

/**
 * El formulario del alta de un local.
 *
 * Pide sólo lo del local. Quién es la persona ya lo dijo CiDiTuc, y se muestra
 * arriba: explica por qué no se lo pregunta, y la ley 25.326 obliga a decir qué
 * datos se guardan y para qué. Las cuentas que creó la Dirección a mano no
 * pasaron por CiDiTuc: a ésas se les pregunta quién responde por el local.
 *
 * El logo, la portada y los horarios no están: se cargan después, en «Ficha del
 * local».
 *
 * Si sale bien no vuelve acá: la acción redirige al panel. Lo único que este
 * componente muestra, además de los campos, son los errores.
 */
export function FormularioAlta({
  identidad,
  conAyudaDeIA,
}: {
  /** Lo que verificó CiDiTuc, o `null` si la cuenta no viene de ahí. */
  identidad: { nombre: string; dni: string } | null;
  conAyudaDeIA: boolean;
}) {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(pedirAltaDeComercio);

  const { errores } = estado;
  const errorDeCondiciones = errores?.aceptaCondiciones;

  return (
    <form {...propsDeFormulario} className="space-y-10" noValidate>
      <div ref={refDeMensaje} className="empty:hidden">
        {estado.ok === false && estado.mensaje && (
          <Alerta tipo="error">{estado.mensaje}</Alerta>
        )}
      </div>

      {identidad && (
        <Alerta tipo="info">
          Estás completando como{" "}
          <strong className="font-semibold">{identidad.nombre}</strong> (DNI{" "}
          {identidad.dni}). Esos datos los tomamos de tu cuenta de CiDiTuc y los
          guardamos para saber quién responde por el local. No se publican (ley
          25.326).
        </Alerta>
      )}

      <Seccion
        titulo="Tu local"
        bajada="Es lo que van a leer los vecinos, y lo que mira la Municipalidad para aprobar el alta."
      >
        <CamposDeIdentidad valores={FICHA_VACIA} errores={errores} />
        <CampoWhatsapp valores={FICHA_VACIA} errores={errores} requerido />
        <CampoDescripcion
          valor=""
          etiqueta={
            <>
              Descripción <Marca publico />
            </>
          }
          errores={errores?.descripcion}
          conAyuda={conAyudaDeIA}
        />
        {!identidad && (
          <Campo
            htmlFor="responsable"
            etiqueta={
              <>
                Responsable <Marca publico={false} />
              </>
            }
            ayuda="Nombre y apellido de quien responde por el local. Lo ve sólo la Municipalidad."
            errores={errores?.responsable}
            requerido
            className="sm:col-span-2"
          >
            <Entrada
              name="responsable"
              maxLength={LARGOS_COMERCIO.responsable}
              autoComplete="name"
              errores={errores?.responsable}
              required
            />
          </Campo>
        )}
      </Seccion>

      <Seccion
        titulo="Otras formas de contacto"
        bajada="Opcionales. El logo, la foto de portada y los horarios los cargás después, desde tu panel."
      >
        <CamposDeContacto
          valores={FICHA_VACIA}
          errores={errores}
          conWhatsapp={false}
        />
      </Seccion>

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
            Con el local aprobado, los cambios de la ficha también se revisan
            antes de publicarse. Mientras tanto se sigue viendo lo anterior.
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
          Mientras se revisa, podés corregir los datos desde tu panel.
        </p>
      </div>
    </form>
  );
}
