import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  COOKIE_ESTADO,
  COOKIE_VOLVER_A,
  consultarPerfil,
  hayIngresoCidituc,
  mismoEstado,
} from "@/lib/cidituc";
import { vincularPersona } from "@/lib/cidituc-vecino";
import { borradoCookie } from "@/lib/cookies";
import { destinoTrasIngreso } from "@/lib/destinos";
import { redireccionRelativa } from "@/lib/redireccion";

/**
 * Vuelta desde CiDiTuc.
 *
 * Esta URL es la que DITEC registra en el login, así que **no se puede
 * mover**: cambiarla obliga a un deploy de ellos.
 *
 * Siempre termina en una redirección a una URL limpia. El token llega en la
 * barra de direcciones y de ahí pasa al historial, a los logs de acceso y a la
 * cabecera `Referer` de la página siguiente: se consume acá, se canjea por
 * nuestra propia sesión y no se guarda en ningún lado.
 */
export const runtime = "nodejs";

/**
 * Redirige y limpia las dos cookies del ingreso.
 *
 * Son de un solo uso: se borran pase lo que pase —también cuando falla—, y con
 * los mismos atributos con que se escribieron, o el navegador ignora el
 * borrado. Si la de `volverA` sobreviviera a un intento fallido, el ingreso
 * siguiente terminaría en el destino de aquél.
 *
 * Relativa y no contra `request.url`: ver `redireccionRelativa`.
 */
function irA(destino: string): NextResponse {
  const respuesta = redireccionRelativa(destino);

  respuesta.cookies.delete(borradoCookie(COOKIE_ESTADO));
  respuesta.cookies.delete(borradoCookie(COOKIE_VOLVER_A));

  return respuesta;
}

/**
 * Cada motivo es un código distinto porque no todos se arreglan igual:
 * «no pudimos consultar tus datos» se reintenta y «tu cuenta no tiene
 * documento» no. La pantalla de ingreso los traduce.
 */
function fallar(motivo: string): NextResponse {
  return irA(`/ingresar?${new URLSearchParams({ error: `cidituc-${motivo}` })}`);
}

export async function GET(request: Request): Promise<NextResponse> {
  if (!hayIngresoCidituc()) {
    return NextResponse.json({ error: "no habilitado" }, { status: 404 });
  }

  const parametros = new URL(request.url).searchParams;
  const almacen = await cookies();

  const token = parametros.get("auth");
  if (!token) return fallar("sin-token");

  const estadoGuardado = almacen.get(COOKIE_ESTADO)?.value;
  if (!mismoEstado(estadoGuardado, parametros.get("state"))) {
    return fallar("estado");
  }

  const perfil = await consultarPerfil(token);
  if (!perfil.ok) return fallar(perfil.motivo);

  // Autenticar no es autorizar: el token prueba quién es la persona, no que
  // pueda hacer algo acá. Lo que sigue es nuestro: encontrar o crear su cuenta
  // y abrir la sesión con el rol que esa cuenta tenga.
  let vinculo;
  try {
    vinculo = await vincularPersona(perfil.persona);
  } catch (causa) {
    console.error("[cidituc] falló el vínculo con la cuenta:", causa);
    return fallar("sin-cuenta");
  }

  if (!vinculo.ok) return fallar(vinculo.motivo);

  // La cookie la pudo escribir cualquiera: `destinoTrasIngreso` sólo acepta
  // una ruta interna segura a la que ese rol pueda entrar, y si no manda a la
  // pantalla del rol.
  return irA(
    destinoTrasIngreso(vinculo.rol, almacen.get(COOKIE_VOLVER_A)?.value),
  );
}
