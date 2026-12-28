import type { Rol } from "@prisma/client";

/**
 * A dónde va cada quien.
 *
 * Es lógica pura —entra un rol o una ruta, sale una ruta— y está separada de
 * `session.ts` por dos motivos: el middleware la necesita y no puede importar
 * nada que toque la base (corre en el runtime Edge), y así se puede probar sin
 * base ni cookies. Las tres capas que deciden destinos —el middleware, el
 * ingreso con contraseña y la vuelta de CiDiTuc— leen de acá, para que no haya
 * tres versiones de la misma regla.
 */

export const RUTA_INGRESO = "/ingresar";

/**
 * A dónde mandan las páginas cuando el token es válido pero la sesión no.
 *
 * Pasa cuando la cuenta se borró o se le revocaron las sesiones (cambio de
 * contraseña, cambio de rol): la firma del token sigue siendo buena, así que
 * el middleware —que no consulta la base— cree que hay sesión, y la página
 * —que sí consulta— sabe que no. Con un `/ingresar` pelado eso es un bucle: la
 * página manda a ingresar, el middleware ve un token firmado y devuelve al
 * panel, y el navegador corta con «demasiadas redirecciones» hasta que el
 * token venza, tres días después.
 *
 * El parámetro le avisa al middleware que esa cookie ya no sirve: la borra y
 * deja ver la pantalla de ingreso. Una página no puede borrarla por su cuenta
 * porque un Server Component no escribe cookies.
 */
export const PARAMETRO_SESION_VENCIDA = "sesion";
export const VALOR_SESION_VENCIDA = "vencida";
export const RUTA_SESION_VENCIDA = `${RUTA_INGRESO}?${PARAMETRO_SESION_VENCIDA}=${VALOR_SESION_VENCIDA}`;

/** Donde se da de alta un comercio. Pide sesión, pero no un rol. */
export const RUTA_ALTA_COMERCIO = "/negocios/alta";

/** Donde alguien sin cuenta postula su local. Es pública. */
export const RUTA_POSTULACION = "/negocios/postular";

/** Lo propio de la cuenta, sea del rol que sea. Hoy, sólo el cambio de clave. */
export const RUTA_CUENTA = "/cuenta";

/**
 * Donde se cambia la contraseña.
 *
 * Es además la única pantalla que ve una cuenta con clave temporal: mientras
 * no la cambie, `src/lib/session.ts` manda acá todo lo demás.
 */
export const RUTA_CAMBIO_DE_CLAVE = `${RUTA_CUENTA}/clave`;

const DESTINOS: Record<Rol, string> = {
  ADMIN: "/admin",
  COMERCIANTE: "/negocios/panel",
  VECINO: "/beneficios",
};

/** La pantalla propia de cada rol: a donde va al entrar, y a donde se lo
 *  devuelve cuando pide una que no es suya. */
export function destinoSegunRol(rol: Rol): string {
  return DESTINOS[rol];
}

/**
 * Qué pide cada parte del sitio.
 *
 *  · `admin`       → sólo ADMIN.
 *  · `comerciante` → sólo COMERCIANTE. El personal municipal no entra al panel
 *                    de un local: no tiene comercio propio que mostrar ahí.
 *  · `sesion`      → cualquiera que haya ingresado. `/negocios/alta` está acá y
 *                    no en `comerciante` porque quien llega a pedir el alta
 *                    todavía es VECINO: el rol se lo da el pedido mismo.
 *                    `/cuenta/*` también: la clave la cambia cualquier rol.
 *  · `acceso`      → la pantalla de ingreso, que no tiene sentido con sesión.
 *  · `publica`     → todo lo demás, incluida `/negocios` a secas.
 */
export type Zona = "admin" | "comerciante" | "sesion" | "acceso" | "publica";

/**
 * ¿La ruta es `base` o algo adentro de `base`?
 *
 * Con `startsWith` a secas, `/administracion` caía en la zona de `/admin` y
 * `/negocios/panelistas` en la del panel. Hoy no existen, pero la regla no
 * tiene por qué depender de qué páginas haya.
 */
function estaBajo(ruta: string, base: string): boolean {
  return ruta === base || ruta.startsWith(`${base}/`);
}

export function zonaDe(pathname: string): Zona {
  if (estaBajo(pathname, "/admin")) return "admin";
  if (estaBajo(pathname, "/negocios/panel")) return "comerciante";
  if (estaBajo(pathname, RUTA_ALTA_COMERCIO)) return "sesion";
  if (estaBajo(pathname, "/mis-cupones")) return "sesion";
  if (estaBajo(pathname, "/mis-tucus")) return "sesion";
  if (estaBajo(pathname, RUTA_CUENTA)) return "sesion";
  if (pathname === RUTA_INGRESO) return "acceso";
  return "publica";
}

/** ¿Ese rol puede ver esa zona? Sólo mira el rol: la sesión se exige antes. */
export function rolPuedeEntrar(rol: Rol, zona: Zona): boolean {
  if (zona === "admin") return rol === "ADMIN";
  if (zona === "comerciante") return rol === "COMERCIANTE";
  return true;
}

/** Más que esto no es una ruta de este sitio: es alguien probando. Además el
 *  valor viaja en una cookie durante el ingreso por CiDiTuc, y una cookie de
 *  más de 4 KB el navegador la descarta. */
const LARGO_MAXIMO_RUTA = 1024;

/**
 * ¿Es una ruta de este sitio, y nada más que eso?
 *
 * Es la validación del `volverA` y de toda redirección que se arme con un valor
 * que vino de afuera. Sin ella, `/ingresar?volverA=https://otro.sitio` sería
 * una redirección abierta servida desde un dominio municipal: el link perfecto
 * para una estafa, porque empieza con la dirección de la Municipalidad.
 *
 * Qué se rechaza, y por qué cada cosa:
 *
 *  · Lo que no empieza con `/`: una URL absoluta (`https://…`), un esquema
 *    (`javascript:…`) o una ruta relativa al lugar donde se esté.
 *  · `//otro.sitio`: es una URL «relativa al protocolo» y el navegador la sigue
 *    a otro dominio.
 *  · Cualquier `\`: los navegadores la tratan como `/`, así que `/\otro.sitio`
 *    es lo mismo que el caso de arriba. No hay ruta nuestra que la lleve.
 *  · Caracteres de control: el navegador **borra** tabulaciones y saltos de
 *    línea de una URL antes de resolverla, así que `/<tab>/otro.sitio` termina
 *    siendo `//otro.sitio` después de haber pasado un chequeo ingenuo. Un salto
 *    de línea, además, no puede ir en una cabecera `Location`.
 */
export function esRutaInternaSegura(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  if (valor.length === 0 || valor.length > LARGO_MAXIMO_RUTA) return false;
  if (!valor.startsWith("/") || valor.startsWith("//")) return false;
  if (valor.includes("\\")) return false;

  for (let i = 0; i < valor.length; i++) {
    const codigo = valor.charCodeAt(i);
    if (codigo < 0x20 || codigo === 0x7f) return false;
  }

  return true;
}

/** La parte de la ruta que mira el middleware: sin `?consulta` ni `#ancla`. */
function soloCamino(ruta: string): string {
  const corte = ruta.search(/[?#]/);
  return corte === -1 ? ruta : ruta.slice(0, corte);
}

/**
 * A dónde mandar a alguien que acaba de ingresar.
 *
 * Respeta el `volverA` si es una ruta interna segura **y** esa persona puede
 * entrar ahí; si no, va a la pantalla de su rol. Lo segundo no es seguridad
 * —el middleware y las páginas igual lo frenarían— sino no mandarlo a rebotar:
 * un vecino que llegó con `volverA=/admin` terminaría en `/beneficios` después
 * de dos redirecciones, y es más limpio decidirlo acá.
 *
 * Volver a `/ingresar` tampoco se acepta: con la sesión recién abierta el
 * middleware lo sacaría de ahí en el acto.
 *
 * `porDefecto` es a dónde va quien no trae un `volverA` que sirva. Casi
 * siempre es la pantalla de su rol; la excepción es la cuenta invitada que
 * todavía no pidió el alta de su local (ver `destinoPropio`).
 */
export function destinoTrasIngreso(
  rol: Rol,
  volverA: unknown,
  porDefecto: string = destinoSegunRol(rol),
): string {
  if (!esRutaInternaSegura(volverA)) return porDefecto;

  const zona = zonaDe(soloCamino(volverA));
  if (zona === "acceso" || !rolPuedeEntrar(rol, zona)) {
    return porDefecto;
  }

  return volverA;
}

/**
 * La pantalla propia de una cuenta, mirando algo más que el rol.
 *
 * Una cuenta que creó la administración para un comerciante nace VECINO —el
 * rol se lo da el pedido de alta, como a todos— y a un VECINO le toca
 * `/beneficios`. Pero esa persona vino a cargar su local: mientras siga como
 * VECINO se la lleva al alta, que es el paso que le falta. Cuando lo da, ya es
 * COMERCIANTE y esto no cambia nada.
 */
export function destinoPropio(cuenta: { rol: Rol; invitada: boolean }): string {
  return cuenta.rol === "VECINO" && cuenta.invitada
    ? RUTA_ALTA_COMERCIO
    : destinoSegunRol(cuenta.rol);
}

/**
 * A dónde va quien ingresó con una clave temporal: a cambiarla, llevando
 * anotado a dónde iba para seguir viaje después.
 *
 * El `volverA` sólo se conserva si es una ruta interna segura; lo vuelve a
 * validar quien lo lee después del cambio (`destinoTrasIngreso`). Volver al
 * propio cambio de clave no se anota: sería un paso en falso.
 */
export function destinoParaCambiarClave(volverA: unknown): string {
  if (
    !esRutaInternaSegura(volverA) ||
    estaBajo(soloCamino(volverA), RUTA_CUENTA)
  ) {
    return RUTA_CAMBIO_DE_CLAVE;
  }

  return `${RUTA_CAMBIO_DE_CLAVE}?${new URLSearchParams({ volverA })}`;
}
