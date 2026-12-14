import { NextResponse, type NextRequest } from "next/server";

import {
  NOMBRE_COOKIE,
  opcionesCookie,
  opcionesParaBorrar,
} from "@/lib/auth/cookie";
import { convieneRenovar, emitirToken, leerToken } from "@/lib/auth/token";
import { atributosCookie } from "@/lib/cookies";
import { demoActual } from "@/lib/demo";
import {
  COOKIE_DEMO,
  llaveDelCamino,
  resolverEnlaceDeDemo,
} from "@/lib/demo-enlace";
import {
  destinoSegunRol,
  PARAMETRO_SESION_VENCIDA,
  rolPuedeEntrar,
  RUTA_INGRESO,
  VALOR_SESION_VENCIDA,
  zonaDe,
} from "@/lib/destinos";
import { crearLimiteDeRitmo, origenDeRed } from "@/lib/limite-de-ritmo";
import { origenPublico } from "@/lib/origen";

/**
 * Tope de aperturas del enlace de demostración: 20 cada diez minutos por
 * dirección de red, contando también las que salen bien.
 *
 * Sobra para un equipo entero abriéndolo desde la misma oficina. A quien
 * prueba llaves lo deja en 2.880 intentos por día contra un espacio de 16^64:
 * no hay nada que adivinar. Vive en la memoria del proceso, como los otros
 * topes (ver src/lib/limite-de-ritmo.ts).
 */
const superaTopeDeEnlaces = crearLimiteDeRitmo({
  ventanaMs: 10 * 60 * 1000,
  maximo: 20,
});

/**
 * Protege las rutas por rol y renueva el token.
 *
 *   /admin/*            → sólo ADMIN
 *   /negocios/panel/*   → sólo COMERCIANTE
 *   /negocios/alta      → cualquiera con sesión (todavía no tiene comercio)
 *   /mis-cupones/*      → cualquiera con sesión
 *   /mis-tucus          → cualquiera con sesión (la página despacha al ADMIN)
 *   /cuenta/*           → cualquiera con sesión (el cambio de clave)
 *   /ingresar           → manda a su pantalla a quien ya tiene sesión
 *   /demo/<llave>       → activa los accesos de demostración en ese navegador,
 *                         si la llave es la buena; si no, no existe (ver abajo)
 *
 * `/negocios` a secas es pública y no se toca. Qué pide cada ruta está en
 * `zonaDe` (src/lib/destinos.ts), no acá, para que el ingreso y la vuelta de
 * CiDiTuc decidan con la misma tabla.
 *
 * El rol se lee del token, que está firmado con un secreto que sólo conoce el
 * servidor: nadie puede escribirse uno propio. Igual es sólo la primera barrera
 * —las páginas y las Server Actions vuelven a verificar contra la tabla
 * `usuarios` con los helpers de `src/lib/session.ts`—, y eso importa porque acá
 * no se consulta la base: un rol que cambió hace un minuto todavía puede venir
 * viejo en el token.
 *
 * Es una verificación de firma local, sin red: no agrega una consulta por
 * página y el sitio no deja de abrirse porque un tercero esté lento.
 */
export async function middleware(peticion: NextRequest) {
  const credencial = await leerToken(peticion.cookies.get(NOMBRE_COOKIE)?.value);

  const { nextUrl } = peticion;
  const zona = zonaDe(nextUrl.pathname);

  /**
   * Renovación deslizante.
   *
   * Pasada la mitad de la vida del token se emite otro, así quien usa la
   * plataforma no se desloguea nunca y quien la abandona caduca a los tres
   * días. Si la emisión fallara —falta el secreto, por ejemplo— se sigue con la
   * sesión actual en vez de tirar la petición: el token viejo todavía vale.
   *
   * Sólo en lecturas (GET y HEAD). Una Server Action es un POST a la misma
   * página, y «cerrar sesión» es una: si acá se renovara, la respuesta saldría
   * con dos `Set-Cookie` para la misma cookie —el token nuevo de acá y el
   * borrado de la acción— y cuál gana depende del orden en que el navegador los
   * lea. Con una sesión por la mitad de su vida, cerrar sesión podía no cerrar
   * nada. Renovar en la siguiente lectura no le cuesta nada a nadie.
   */
  async function conTokenRenovado(respuesta: NextResponse): Promise<NextResponse> {
    const esLectura = peticion.method === "GET" || peticion.method === "HEAD";
    if (!credencial || !esLectura || !convieneRenovar(credencial)) {
      return respuesta;
    }

    try {
      // Con el ingreso del token que reemplaza: renovar no puede volver a
      // abrir una sesión revocada (acá no se consulta la base para saberlo).
      const token = await emitirToken(
        credencial.usuarioId,
        credencial.rol,
        credencial.iniciadaEn,
      );
      respuesta.cookies.set(NOMBRE_COOKIE, token, opcionesCookie());
    } catch (error) {
      console.error("[auth] no se pudo renovar el token:", error);
    }

    return respuesta;
  }

  /**
   * Redirige a una ruta interna, armando la dirección con el origen PÚBLICO.
   *
   * No va `new URL(destino, nextUrl)`: detrás de nginx la URL de la petición es
   * la del proceso (`localhost:3027`), no la pública, y el vecino terminaba
   * redirigido a su propia máquina. Pasó en el primer despliegue de la
   * plataforma (11/12/2026); en desarrollo no se nota porque ahí las dos
   * direcciones coinciden.
   *
   * Tampoco sirve una `Location` relativa, que es lo que hacen los route
   * handlers (`redireccionRelativa`): el middleware de Next exige una URL
   * absoluta y responde 500 si no lo es. Por eso el origen sale de
   * `origenPublico`: `NEXT_PUBLIC_APP_URL` y, si no, las cabeceras que pone
   * nginx. Los destinos son siempre rutas internas (`RUTA_INGRESO`,
   * `destinoSegunRol`), nunca algo que venga del visitante.
   */
  function redirigirA(destino: string): Promise<NextResponse> {
    const origen =
      origenPublico(process.env.NEXT_PUBLIC_APP_URL, peticion.headers) ??
      nextUrl.origin;
    return conTokenRenovado(NextResponse.redirect(new URL(destino, origen)));
  }

  /**
   * El enlace secreto de la demostración.
   *
   * Se resuelve acá y **no existe ninguna ruta `/demo`** en `src/app`: con
   * la llave equivocada, con la demostración apagada o vencida, o pasado el
   * tope, esto devuelve `null` y la petición sigue por el camino de cualquier
   * dirección inexistente, hasta el mismo 404. No hay diferencia que medir
   * porque no hay dos respuestas: es la misma. El porqué largo está en
   * `src/lib/demo-enlace.ts`.
   *
   * Con la llave buena se planta la cookie de activación y se manda a
   * `/ingresar`, que es donde aparecen los botones. La respuesta no se guarda
   * en ninguna caché, no se indexa y no deja la dirección —que lleva la
   * llave— en el `Referer` de lo que se cargue después.
   *
   * Si algo falla (falta `SESION_SECRETO`, por ejemplo) se registra **sin la
   * llave ni la ruta** y se sigue de largo: un 404, no un 500 que delate la
   * ruta.
   */
  // Sólo para `/demo/<algo>`: el resto de las peticiones no evalúa nada de
  // la demostración acá.
  if (llaveDelCamino(nextUrl.pathname) !== null) {
    try {
      const activacion = await resolverEnlaceDeDemo({
        metodo: peticion.method,
        pathname: nextUrl.pathname,
        origen: origenDeRed(peticion.headers),
        estado: demoActual(),
        ahora: new Date(),
        superaTope: superaTopeDeEnlaces,
      });

      if (activacion) {
        const respuesta = await redirigirA(RUTA_INGRESO);
        respuesta.cookies.set(COOKIE_DEMO, activacion.token, {
          ...atributosCookie(),
          maxAge: activacion.maxAge,
        });
        respuesta.headers.set("Referrer-Policy", "no-referrer");
        respuesta.headers.set("Cache-Control", "no-store");
        respuesta.headers.set("X-Robots-Tag", "noindex");
        return respuesta;
      }
    } catch (error) {
      console.error(
        "[demo] no se pudo activar la demostración:",
        error instanceof Error ? error.name : "error desconocido",
      );
    }
  }

  if (zona === "acceso") {
    if (!credencial) return NextResponse.next();

    // Una página dijo que esta sesión ya no vale aunque el token esté bien
    // firmado (cuenta borrada o sesiones revocadas): se borra la cookie y se
    // deja ver el ingreso. Sin esto la persona queda rebotando entre su panel
    // y esta pantalla. Ver `RUTA_SESION_VENCIDA`.
    //
    // Cualquiera puede escribir el parámetro a mano, y lo único que consigue
    // es cerrar su propia sesión.
    if (
      nextUrl.searchParams.get(PARAMETRO_SESION_VENCIDA) === VALOR_SESION_VENCIDA
    ) {
      const respuesta = NextResponse.next();
      respuesta.cookies.set(NOMBRE_COOKIE, "", opcionesParaBorrar());
      return respuesta;
    }

    // Ya autenticado: no tiene sentido volver a ver la pantalla de ingreso.
    return redirigirA(destinoSegunRol(credencial.rol));
  }

  if (zona !== "publica") {
    if (!credencial) {
      const consulta = new URLSearchParams({
        // Para volver a donde quería entrar después de iniciar sesión.
        volverA: nextUrl.pathname + nextUrl.search,
      });
      return redirigirA(`${RUTA_INGRESO}?${consulta}`);
    }

    // Quien no tiene el rol pedido va a su propia pantalla, no a un cartel de
    // «prohibido»: casi siempre es alguien que siguió un link que no era para
    // él, no un ataque.
    if (!rolPuedeEntrar(credencial.rol, zona)) {
      return redirigirA(destinoSegunRol(credencial.rol));
    }
  }

  return conTokenRenovado(NextResponse.next());
}

/**
 * Corre en todas las páginas y no sólo en las protegidas, por la renovación:
 * un vecino pasa casi todo su tiempo en páginas públicas (`/beneficios`, el
 * directorio), y si el token sólo se renovara al entrar a `/mis-cupones` se le
 * caería la sesión a los tres días aunque use el sitio a diario.
 *
 * Lo que se saltea, y por qué:
 *
 *  · `_next/static`, `_next/image` y todo lo que termina en extensión de
 *    imagen, ícono o fuente: son archivos, no páginas. No tienen sesión que
 *    mirar y son la enorme mayoría de las peticiones.
 *  · `mercado/`: las fotos del sitio, en `public/mercado`.
 *  · `archivos/`: las imágenes que suben los comercios (las sirve nginx o
 *    `src/app/archivos`).
 *  · `auth/`: la ida y la vuelta de CiDiTuc. La vuelta **abre** una sesión; si
 *    el middleware renovara ahí la sesión anterior, la respuesta llevaría dos
 *    cookies de sesión distintas.
 *
 * La segunda entrada es el enlace de la demostración, **con cualquier
 * terminación**: la primera regla saltea lo que termina en `.png` y demás, y
 * `/demo/algo.png` tiene que pasar por acá igual que `/demo/algo` (da lo
 * mismo: sin la llave, ninguna de las dos existe).
 *
 * Tiene que ser un literal: Next lo lee al compilar, sin ejecutar el archivo.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|mercado/|archivos/|auth/|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?|txt|xml|webmanifest)$).*)",
    "/demo/:camino*",
  ],
};
