import { NextResponse } from "next/server";

import {
  COOKIE_ESTADO,
  COOKIE_VOLVER_A,
  DURACION_ESTADO,
  hayIngresoCidituc,
  nuevoEstado,
  urlDeIngreso,
} from "@/lib/cidituc";
import { atributosCookie, borradoCookie } from "@/lib/cookies";
import { esRutaInternaSegura } from "@/lib/destinos";

/**
 * Salida hacia CiDiTuc.
 *
 * El botón «Ingresar con CiDiTuc» no apunta al login: apunta acá. Una
 * página no puede escribir cookies mientras se dibuja, y hace falta plantar la
 * del `state` **antes** de redirigir.
 *
 * Por qué el `state`: sin él, alguien puede pedir un token con su propia
 * cuenta, no usarlo, y mandarle a otra persona el link del callback con ese
 * token. El token es legítimo, así que la víctima queda adentro con una sesión
 * ajena sin enterarse. Con el `state`, un link fabricado por otro no trae el
 * número que está en la cookie de quien lo abre.
 */
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  if (!hayIngresoCidituc()) {
    return NextResponse.json({ error: "no habilitado" }, { status: 404 });
  }

  const estado = nuevoEstado();
  // Acá sí va `NextResponse.redirect`: el destino es otro sitio y la URL es
  // absoluta. El problema de `request.url` detrás de nginx es sólo de las
  // redirecciones internas (ver `redireccionRelativa`).
  const respuesta = NextResponse.redirect(urlDeIngreso(estado));

  respuesta.cookies.set(COOKIE_ESTADO, estado, {
    ...atributosCookie(),
    maxAge: DURACION_ESTADO,
  });

  // A dónde quería ir: no puede viajar por CiDiTuc, así que espera en una
  // cookie. Se valida acá y de nuevo a la vuelta. Si no vino —o vino algo que
  // no es una ruta nuestra— se borra la que pudiera haber quedado de un intento
  // anterior: si no, este ingreso terminaría en el destino de aquel.
  const volverA = new URL(request.url).searchParams.get("volverA");

  if (esRutaInternaSegura(volverA)) {
    respuesta.cookies.set(COOKIE_VOLVER_A, volverA, {
      ...atributosCookie(),
      maxAge: DURACION_ESTADO,
    });
  } else {
    respuesta.cookies.delete(borradoCookie(COOKIE_VOLVER_A));
  }

  return respuesta;
}
