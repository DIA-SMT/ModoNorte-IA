"use client";

import { enviarPostulacion } from "@/actions/postulaciones";
import { CampoDescripcion } from "@/components/comerciante/campo-descripcion";
import {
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
 * El formulario para postular un local sin tener cuenta.
 *
 * Son los campos del alta más los de la persona, que acá no los sabe nadie. No
 * ofrece la ayuda para escribir la descripción: cada pedido a la IA cuesta, y
 * esta página la abre cualquiera.
 */
export function FormularioPostulacion() {
  const { estado, enviando, propsDeFormulario, refDeMensaje } =
    useFormularioConEstado(enviarPostulacion);

  const { errores } = estado;
  const errorDeCondiciones = errores?.aceptaCondiciones;

  return (
    <form {...propsDeFormulario} className="space-y-10" noValidate>
      <div ref={refDeMensaje} className="empty:hidden">
        {estado.ok === false && estado.mensaje && (
          <Alerta tipo="error">{estado.mensaje}</Alerta>
        )}
      </div>

      {/* Para los robots: una persona no lo ve ni llega con el teclado. */}
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Empresa
          <input name="empresa" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Seccion
        titulo="Tu local"
        bajada="Es lo que van a leer los vecinos si la postulación se acepta."
      >
        <CamposDeIdentidad
          valores={FICHA_VACIA}
          errores={errores}
          lugarOpcional
        />
        <Campo
          htmlFor="instagram"
          etiqueta={
            <>
              Instagram <Marca publico />
            </>
          }
          ayuda="Opcional. Tu usuario, por ejemplo @milocal."
          errores={errores?.instagram}
        >
          <Entrada
            name="instagram"
            maxLength={120}
            autoCapitalize="none"
            spellCheck={false}
            errores={errores?.instagram}
          />
        </Campo>
        <CampoDescripcion
          valor=""
          etiqueta={
            <>
              Descripción <Marca publico />
            </>
          }
          errores={errores?.descripcion}
          conAyuda={false}
        />
      </Seccion>

      <Seccion
        titulo="Quién responde por el local"
        bajada="Para saber quién se postula y poder contestarte."
      >
        <Campo
          htmlFor="responsable"
          etiqueta={
            <>
              Nombre y apellido <Marca publico={false} />
            </>
          }
          errores={errores?.responsable}
          requerido
        >
          <Entrada
            name="responsable"
            maxLength={LARGOS_COMERCIO.responsable}
            autoComplete="name"
            errores={errores?.responsable}
            required
          />
        </Campo>
        <Campo
          htmlFor="documento"
          etiqueta={
            <>
              DNI o CUIL <Marca publico={false} />
            </>
          }
          errores={errores?.documento}
          requerido
        >
          <Entrada
            name="documento"
            inputMode="numeric"
            maxLength={20}
            autoComplete="off"
            errores={errores?.documento}
            required
          />
        </Campo>
        <Campo
          htmlFor="email"
          etiqueta={
            <>
              Correo electrónico <Marca publico={false} />
            </>
          }
          ayuda="Con éste vas a entrar a tu panel si la postulación se acepta."
          errores={errores?.email}
          requerido
        >
          <Entrada
            name="email"
            type="email"
            maxLength={160}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            errores={errores?.email}
            required
          />
        </Campo>
        <CampoWhatsapp valores={FICHA_VACIA} errores={errores} requerido />
      </Seccion>

      <fieldset className="min-w-0 rounded-2xl border border-tinta-900/10 bg-papel-50 p-5 sm:p-6">
        <legend className="titulo float-left w-full text-2xl text-tinta-900">
          Antes de enviarla
        </legend>
        <ul className="clear-both list-disc space-y-2 pt-4 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            La Municipalidad revisa cada postulación. Postularte no asegura un
            lugar en el Mercado.
          </li>
          <li>
            Tu nombre, tu documento y tu correo los ve sólo el personal
            municipal que la revisa. Se usan para eso y para contactarte (ley
            25.326).
          </li>
          <li>
            Si se acepta, se publican los datos marcados «Se publica», también
            el WhatsApp. Después los podés cambiar desde tu panel.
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
              Lo leí y estoy de acuerdo.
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

      <BotonEnvio tamanio="lg" enviando={enviando} textoEnviando="Enviando…">
        Enviar mi postulación
      </BotonEnvio>
    </form>
  );
}
