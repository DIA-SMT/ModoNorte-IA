"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import {
  crearCuentaDeComerciante,
  restablecerClaveDeCuentaInvitada,
} from "@/actions/admin";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { Campo, Entrada } from "@/components/ui/campo";
import { IconoTilde } from "@/components/ui/iconos";
import {
  agruparClave,
  ESTADO_INICIAL_DE_CLAVE,
  type EstadoDeClaveGenerada,
} from "@/lib/claves";

/**
 * Lo interactivo de `/admin/cuentas`: el alta de una cuenta, el botón de
 * restablecer y el cartel con la clave recién generada.
 *
 * La clave llega en el estado de la acción (`useActionState`) y vive sólo en
 * la memoria de esta página: no se guarda en `localStorage`, no va a la URL y
 * no vuelve a pedirse. Al recargar, o al apretar «Ya la pasé», desaparece.
 */

type Generada = NonNullable<EstadoDeClaveGenerada["generada"]>;

/**
 * El cartel de la clave temporal. Tiene que ser inequívoco: qué es, de quién
 * es, y que no se vuelve a mostrar.
 *
 * La clave se dibuja en grupos de cuatro para leerla o dictarla, pero los
 * grupos se separan con margen y no con espacios: lo que se selecciona a mano
 * o se copia con el botón es la clave tal cual, sin espacios. Para un lector
 * de pantalla va deletreada, carácter por carácter.
 *
 * Al aparecer toma el foco: quien usa teclado o lector de pantalla se entera
 * de que la clave está ahí sin tener que buscarla.
 */
export function ClaveGenerada({
  generada,
  titulo,
  alDescartar,
}: {
  generada: Generada;
  titulo: string;
  alDescartar: () => void;
}) {
  const referencia = useRef<HTMLDivElement | null>(null);
  // Se recuerda QUÉ clave se copió, no un sí o no: si llega otra clave al
  // mismo cartel, el «Copiada» de la anterior deja de valer solo.
  const [resultado, setResultado] = useState<{
    de: Generada;
    salioBien: boolean;
  } | null>(null);
  const copia = resultado?.de === generada ? resultado.salioBien : null;

  useEffect(() => {
    referencia.current?.focus({ preventScroll: true });
    referencia.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [generada]);

  async function copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(generada.clave);
      setResultado({ de: generada, salioBien: true });
    } catch {
      // Sin permiso o sin HTTPS no hay portapapeles: la clave se puede
      // seleccionar a mano igual.
      setResultado({ de: generada, salioBien: false });
    }
  }

  return (
    <div
      ref={referencia}
      tabIndex={-1}
      role="group"
      aria-label={titulo}
      className="rounded-3xl border-2 border-acento-500 bg-acento-50 p-5 outline-none focus-visible:ring-4 focus-visible:ring-acento-400/50 sm:p-7"
    >
      <p className="volanta text-acento-900">Se muestra una sola vez</p>
      <h3 className="titulo mt-3 text-2xl text-tinta-900">{titulo}</h3>
      <p className="mt-1 text-sm break-words text-slate-700">
        {generada.nombre} · <span className="break-all">{generada.email}</span>
      </p>

      <p
        className="mt-5 rounded-2xl border border-tinta-900/15 bg-white px-3 py-5 text-center font-mono text-2xl font-semibold tracking-[0.1em] text-tinta-900 select-all sm:text-4xl"
        aria-label={`Clave temporal: ${generada.clave.split("").join(" ")}`}
      >
        {agruparClave(generada.clave).map((grupo, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="inline-block not-last:mr-[0.55em]"
          >
            {grupo}
          </span>
        ))}
      </p>
      <p className="mt-2 text-center text-xs text-slate-600">
        Son 12 caracteres, sin espacios. Los grupos son sólo para leerla.
      </p>

      <p className="mt-5 leading-relaxed font-medium text-tinta-900">
        Copiala ahora y pasásela a la persona por un medio seguro. No se
        vuelve a mostrar. Va a tener que cambiarla la primera vez que entre.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Boton type="button" variante="primario" onClick={copiar}>
          {copia === true && <IconoTilde className="size-4" />}
          {copia === true ? "Copiada" : "Copiar la clave"}
        </Boton>
        <Boton type="button" variante="contorno" onClick={alDescartar}>
          Ya la pasé: quitarla de la pantalla
        </Boton>
      </div>
      <p role="status" className="mt-3 text-sm text-slate-700 empty:hidden">
        {copia === true && "Quedó en el portapapeles, sin espacios."}
        {copia === false &&
          "No se pudo copiar sola: seleccionala y copiala a mano."}
      </p>
    </div>
  );
}

/**
 * Una acción que devuelve una clave, con lo que hace falta para mostrarla una
 * vez y poder sacarla de la pantalla.
 *
 * El envío se despacha a mano, igual que en `useFormularioConEstado`: si lo
 * despachara React, el formulario se vaciaría también cuando la acción
 * devuelve un error, y habría que volver a escribir nombre y correo por un
 * correo repetido.
 */
export function useAccionConClave(
  accion: (
    estado: EstadoDeClaveGenerada,
    datos: FormData,
  ) => Promise<EstadoDeClaveGenerada>,
) {
  const [estado, despachar, enviando] = useActionState(
    accion,
    ESTADO_INICIAL_DE_CLAVE,
  );
  // El estado de una acción no se puede borrar desde afuera: para «quitarla
  // de la pantalla» se recuerda cuál fue el que se descartó.
  const [descartado, setDescartado] = useState<EstadoDeClaveGenerada | null>(
    null,
  );

  const generada =
    estado.generada && descartado !== estado ? estado.generada : null;

  function enviar(evento: FormEvent<HTMLFormElement>): void {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    startTransition(() => despachar(datos));
  }

  return {
    estado,
    enviando,
    generada,
    despachar,
    enviar,
    descartar: () => setDescartado(estado),
  };
}

/**
 * El alta de una cuenta de comerciante.
 *
 * No tiene campo de contraseña, y es a propósito: la clave la genera el
 * sistema. Cuando sale bien, el formulario se vacía —está listo para la
 * cuenta siguiente— y arriba queda el cartel con la clave.
 */
export function FormularioCuentaNueva() {
  const { estado, enviando, generada, despachar, enviar, descartar } =
    useAccionConClave(crearCuentaDeComerciante);
  const formulario = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (estado.generada) formulario.current?.reset();
  }, [estado]);

  const errores = estado.errores;
  const hayErroresDeCampo = Boolean(errores && Object.keys(errores).length > 0);

  return (
    <div className="space-y-6">
      {generada && (
        <ClaveGenerada
          generada={generada}
          titulo="Cuenta creada: ésta es su clave temporal"
          alDescartar={descartar}
        />
      )}

      <form
        ref={formulario}
        action={despachar}
        onSubmit={enviar}
        className="grid gap-5 sm:grid-cols-2"
      >
        {estado.ok === false && estado.mensaje && (
          <Alerta tipo="error" className="sm:col-span-2">
            {estado.mensaje}
            {hayErroresDeCampo && " Revisá lo marcado."}
          </Alerta>
        )}

        <Campo
          htmlFor="nombre"
          etiqueta="Nombre y apellido"
          ayuda="De la persona que va a manejar la cuenta del local."
          errores={errores?.nombre}
          requerido
        >
          <Entrada
            name="nombre"
            type="text"
            autoComplete="off"
            maxLength={120}
            errores={errores?.nombre}
            required
          />
        </Campo>

        <Campo
          htmlFor="email"
          etiqueta="Correo electrónico"
          ayuda="Es con lo que va a ingresar. Se guarda en minúsculas."
          errores={errores?.email}
          requerido
        >
          <Entrada
            name="email"
            type="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={160}
            errores={errores?.email}
            required
          />
        </Campo>

        <Campo
          htmlFor="documento"
          etiqueta="DNI o CUIL (opcional)"
          ayuda="Si lo cargás, cuando el ingreso con CiDiTuc esté habilitado esa persona va a poder entrar por ahí a esta misma cuenta: CiDiTuc la reconoce por el documento, no por el correo. Sin documento, la cuenta entra sólo con correo y contraseña."
          errores={errores?.documento}
          className="sm:col-span-2"
        >
          <Entrada
            name="documento"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
            placeholder="20-12345678-6"
            errores={errores?.documento}
            className="sm:max-w-xs"
          />
        </Campo>

        <div className="space-y-3 sm:col-span-2">
          <p className="text-sm leading-relaxed text-slate-600">
            La contraseña no la escribís vos: el sistema genera una clave
            temporal y te la muestra <strong>una sola vez</strong>, acá mismo,
            para que se la pases a la persona.
          </p>
          <BotonEnvio enviando={enviando} textoEnviando="Creando la cuenta…">
            Crear la cuenta y generar la clave
          </BotonEnvio>
        </div>
      </form>
    </div>
  );
}

/**
 * «Restablecer clave» de una cuenta de la lista.
 *
 * Devuelve hermanos y no una caja: la fila de la cuenta es una grilla, el
 * botón va en su columna y el cartel con la clave ocupa el ancho entero de la
 * fila (`col-span-full`), que es lo que hace falta para que se lea en un
 * celular.
 *
 * Pide confirmación porque no es gratis para el comerciante: le cierra las
 * sesiones y la clave que tenía deja de servir en el acto.
 */
export function RestablecerClave({
  id,
  nombre,
}: {
  id: string;
  nombre: string;
}) {
  const { estado, enviando, generada, despachar, enviar, descartar } =
    useAccionConClave(restablecerClaveDeCuentaInvitada);

  function confirmarYEnviar(evento: FormEvent<HTMLFormElement>): void {
    const pregunta =
      `¿Restablecer la clave de ${nombre}?\n\n` +
      "La que tiene ahora deja de servir y se le cierran las sesiones abiertas. " +
      "Vas a ver una clave temporal nueva, una sola vez, para pasársela.";

    if (!window.confirm(pregunta)) {
      evento.preventDefault();
      return;
    }
    enviar(evento);
  }

  return (
    <>
      <form
        action={despachar}
        onSubmit={confirmarYEnviar}
        className="lg:justify-self-end"
      >
        <input type="hidden" name="id" value={id} />
        <BotonEnvio
          variante="contorno"
          tamanio="sm"
          enviando={enviando}
          textoEnviando="Un momento…"
        >
          Restablecer clave
          <span className="sr-only"> de {nombre}</span>
        </BotonEnvio>
      </form>

      {estado.ok === false && estado.mensaje && (
        <Alerta tipo="error" className="col-span-full">
          {estado.mensaje}
        </Alerta>
      )}

      {generada && (
        <div className="col-span-full">
          <ClaveGenerada
            generada={generada}
            titulo="Clave restablecida: ésta es la nueva clave temporal"
            alDescartar={descartar}
          />
        </div>
      )}
    </>
  );
}
