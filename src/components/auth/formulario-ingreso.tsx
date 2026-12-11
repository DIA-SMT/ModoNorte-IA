"use client";

import { useActionState } from "react";

import { iniciarSesion } from "@/actions/auth";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { Campo, Entrada } from "@/components/ui/campo";
import { ESTADO_INICIAL } from "@/lib/form";

/**
 * Formulario de correo y contraseña: la puerta de los comercios con cuenta
 * creada por la Municipalidad y la de la administración.
 *
 * El error de credenciales es uno solo, venga de donde venga: no dice si el
 * correo existe, si la contraseña está mal o si esa cuenta entra por CiDiTuc.
 *
 * `volverA` viaja en un campo oculto y la acción lo vuelve a validar: lo que
 * llega en un formulario lo puede haber escrito cualquiera.
 */
export function FormularioIngreso({ volverA }: { volverA: string }) {
  const [estado, accion] = useActionState(iniciarSesion, ESTADO_INICIAL);

  return (
    <form action={accion} className="space-y-4" noValidate>
      <input type="hidden" name="volverA" value={volverA} />

      {estado.ok === false && estado.mensaje && (
        <Alerta tipo="error">{estado.mensaje}</Alerta>
      )}

      <Campo
        htmlFor="email"
        etiqueta="Correo electrónico"
        errores={estado.errores?.email}
        requerido
      >
        <Entrada
          name="email"
          type="email"
          autoComplete="username"
          placeholder="nombre@ejemplo.com"
          errores={estado.errores?.email}
          required
        />
      </Campo>

      <Campo
        htmlFor="password"
        etiqueta="Contraseña"
        errores={estado.errores?.password}
        requerido
      >
        <Entrada
          name="password"
          type="password"
          autoComplete="current-password"
          errores={estado.errores?.password}
          required
        />
      </Campo>

      <BotonEnvio ancho textoEnviando="Ingresando…">
        Ingresar
      </BotonEnvio>
    </form>
  );
}
