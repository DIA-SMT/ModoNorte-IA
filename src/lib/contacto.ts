/**
 * Los enlaces de contacto de un local, armados con desconfianza.
 *
 * Lo que hay en la base lo escribió un comerciante en un formulario, y de ahí
 * sale un `href` en una página firmada por la Municipalidad. Las validaciones
 * del alta ya lo limpian, pero un dato puede haber entrado por otra vía —el
 * seed, una corrección a mano en la base—, así que se vuelve a mirar acá, que
 * es donde se convierte en un enlace. Lo que no pasa no se muestra: mejor un
 * local sin Instagram que un enlace a cualquier lado.
 *
 * Es lógica pura.
 */

export interface EnlaceDeContacto {
  href: string;
  /** Lo que se lee en pantalla. */
  texto: string;
}

/**
 * El sitio web, sólo si es `http` o `https`.
 *
 * Es el chequeo que importa de este archivo: un `javascript:…` guardado como
 * sitio web sería código corriendo en el dominio municipal al primer clic. Se
 * parsea con `URL` y se mira el protocolo ya resuelto, que es lo que va a usar
 * el navegador, en vez de comparar el comienzo del texto.
 */
export function enlaceSitioWeb(
  valor: string | null | undefined,
): EnlaceDeContacto | null {
  const texto = valor?.trim();
  if (!texto) return null;

  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  // `https://usuario:clave@banco.com.otro.sitio`: la parte de usuario sirve
  // para disfrazar a dónde va un enlace. Ningún comercio la necesita.
  if (url.username || url.password) return null;

  const camino = url.pathname === "/" ? "" : url.pathname;
  return {
    href: url.href,
    texto: `${url.hostname.replace(/^www\./, "")}${camino}`,
  };
}

/** Letras, números, punto y guion bajo, hasta 30: lo que admite Instagram. */
const USUARIO_INSTAGRAM = /^[A-Za-z0-9._]{1,30}$/;

/** El perfil de Instagram. En la base va el usuario, sin `@` ni dirección. */
export function enlaceInstagram(
  valor: string | null | undefined,
): EnlaceDeContacto | null {
  const usuario = valor?.trim().replace(/^@/, "");
  if (!usuario || !USUARIO_INSTAGRAM.test(usuario)) return null;

  return {
    href: `https://www.instagram.com/${usuario}/`,
    texto: `@${usuario}`,
  };
}

/**
 * El teléfono, para llamar con un toque.
 *
 * Se guarda como lo escribieron («(0381) 421-0000»), así que para el `tel:` se
 * dejan sólo los dígitos y el `+` inicial. Con menos de seis dígitos no es un
 * teléfono: se muestra el texto, pero sin enlace.
 */
export function enlaceTelefono(
  valor: string | null | undefined,
): EnlaceDeContacto | null {
  const texto = valor?.trim();
  if (!texto) return null;

  const digitos = texto.replace(/\D/g, "");
  if (digitos.length < 6 || digitos.length > 15) return null;

  return {
    href: `tel:${texto.startsWith("+") ? "+" : ""}${digitos}`,
    texto,
  };
}
