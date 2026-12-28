import { SignJWT, jwtVerify } from "jose";

import { secretoDeFirma } from "@/lib/auth/token";
import type { PersonaCidituc } from "@/lib/cidituc";
import { nombreCookie } from "@/lib/cookies";

/**
 * Quien llega desde el botón del Mercado en CiDiTuc, entre que el servidor
 * validó su token y que la persona confirma que es ella. Viene de FerIA.
 *
 * **Por qué hace falta confirmar.** El token llega en un enlace, y cualquiera
 * puede armar ese enlace con su propio token y mandárselo a otro. Si la sesión
 * se abriera sola, quien lo abre quedaría adentro de una cuenta ajena sin darse
 * cuenta, y lo que cargue —su local, su teléfono— iría a parar a esa cuenta.
 * En el ingreso normal eso lo frena el `state`, pero acá el viaje no empieza en
 * este sitio y no hay dónde plantarlo. Lo reemplaza un clic: la pantalla
 * muestra el nombre de la cuenta antes de entrar.
 *
 * **Qué se guarda.** No el token de CiDiTuc, que se consume en la ruta y no
 * queda en ningún lado, sino la persona que ese token probó, firmada por
 * nosotros: con una cookie sin firma cualquiera escribiría el documento de otro
 * y entraría a su local.
 */

export const COOKIE_PENDIENTE = nombreCookie("mercado_cidituc_pendiente");

/** Diez minutos, como el `state` del ingreso: alcanza para leer y tocar. */
export const DURACION_PENDIENTE = 600;

/**
 * Separa este token del de sesión y del de demostración, que se firman con el
 * mismo secreto. `leerToken` rechaza cualquiera que traiga audiencia.
 */
const PROPOSITO = "mercado:cidituc-boton";

export async function firmarPendiente(
  persona: PersonaCidituc,
): Promise<string> {
  return new SignJWT({
    doc: persona.documento,
    nom: persona.nombre,
    mail: persona.email,
    pid: persona.id,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(PROPOSITO)
    .setIssuedAt()
    .setExpirationTime(`${DURACION_PENDIENTE}s`)
    .sign(secretoDeFirma());
}

function textoONulo(valor: unknown): string | null {
  return typeof valor === "string" && valor !== "" ? valor : null;
}

/**
 * La persona del acceso pendiente, o `null` si no hay, venció o no la firmamos
 * nosotros. Todos los casos malos dan lo mismo.
 */
export async function leerPendiente(
  valor: string | undefined | null,
): Promise<PersonaCidituc | null> {
  if (!valor) return null;

  try {
    const { payload } = await jwtVerify(valor, secretoDeFirma(), {
      algorithms: ["HS256"],
      audience: PROPOSITO,
    });

    // La misma regla que `personaDeRespuesta`: sin documento no hay cuenta.
    const documento = payload["doc"];
    if (typeof documento !== "string" || !/^\d{6,11}$/.test(documento)) {
      return null;
    }

    return {
      documento,
      nombre: textoONulo(payload["nom"]),
      email: textoONulo(payload["mail"]),
      id: textoONulo(payload["pid"]),
    };
  } catch {
    return null;
  }
}

/** «JUAN CARLOS PEREZ» → «Juan». Para saludar. */
export function nombreDePila(nombre: string | null): string | null {
  const primero = nombre?.trim().split(/\s+/)[0];
  if (!primero) return null;
  return (
    primero.charAt(0).toLocaleUpperCase("es-AR") +
    primero.slice(1).toLocaleLowerCase("es-AR")
  );
}
