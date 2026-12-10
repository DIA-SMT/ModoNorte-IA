import { Agent, request as pedirHttps } from "node:https";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { rootCertificates } from "node:tls";

import { nombreCookie } from "@/lib/cookies";

/**
 * Ingreso con CiDiTuc, la identidad digital de la Municipalidad.
 *
 * **No es OpenID Connect.** No hay `client_id`, ni `client_secret`, ni
 * descubrimiento: la app se manda al login de Ciudad Digital, la persona
 * vuelve con un token en la URL y ese token se valida consultando el perfil.
 * Si el backend contesta el perfil, el token es bueno.
 *
 * Lo único que pide DITEC es registrar la app en ese login, en
 * `src/routes/PrivateRoute.jsx` del repo `ditec-desarrollo/cidituc`. Eso es un
 * cambio en **su** repo y un deploy de **ellos**: hasta que el bundle
 * desplegado de ciudaddigital.smt.gob.ar nombre nuestro callback, la persona
 * entra bien a CiDiTuc y queda varada ahí, sin mensaje. Por eso el botón se
 * prende recién después de verificarlo, con `CIDITUC_INGRESO_HABILITADO`.
 *
 * Este archivo viene de FerIA casi sin cambios, y cada comentario de acá abajo
 * es una trampa en la que ya se cayó allá (o antes, en el Presupuesto
 * Participativo y en el Portal del Becario). La especificación completa está en
 * el documento «Integrar el login de CIDITUC» de la Dirección.
 *
 * Acá es la puerta de vecinos y comerciantes: para pedir un cupón o dar de alta
 * un local hay que ser alguien, y CiDiTuc es quien lo prueba. Mirar el
 * directorio y los beneficios no pide cuenta.
 */

// Las URLs van en el código y no en el entorno a propósito: la de ingreso
// lleva un `#`, y en un archivo `.env` el `#` abre un comentario y se come el
// resto de la línea. La redirección moría en silencio.
const LOGIN = "https://ciudaddigital.smt.gob.ar";
const PERFIL = "https://estadisticas.smt.gob.ar:5000/usuarios/authStatus";

/**
 * La clave con la que DITEC registró esta app en el login (el `next`).
 *
 * La URL del callback que se registre tiene que ser la del dominio definitivo
 * (`https://<dominio>/auth/cidituc/callback`), porque **no se puede cambiar
 * después sin un deploy de ellos**.
 *
 * Nada de este archivo depende del dominio: el callback redirige con rutas
 * relativas (`redireccionRelativa`).
 *
 * `||` y no `??`: el `.env.example` trae `CIDITUC_APP=""`, y una variable
 * vacía no es `undefined`. Con `??` la URL salía con `next=` vacío y el login
 * no sabía a qué app devolver a la persona.
 */
export const CLAVE_APP = process.env.CIDITUC_APP || "mercado";

export const COOKIE_ESTADO = nombreCookie("mercado_cidituc_estado");

/**
 * A dónde quería ir la persona antes de salir hacia CiDiTuc.
 *
 * El `volverA` no puede viajar en la URL: el login de Ciudad Digital sólo
 * devuelve el token y el `state`, y lo demás se pierde. Va en una cookie al
 * lado de la del estado, con la misma duración y los mismos atributos, y se
 * borra en la vuelta pase lo que pase.
 *
 * Lo que trae se vuelve a validar al leerlo: una cookie la puede escribir el
 * navegador de quien quiera.
 */
export const COOKIE_VOLVER_A = nombreCookie("mercado_cidituc_volver");

/** Diez minutos y un solo uso: alcanza para entrar, no para quedar colgado. */
export const DURACION_ESTADO = 600;

export function hayIngresoCidituc(): boolean {
  return process.env.CIDITUC_INGRESO_HABILITADO === "true";
}

export function nuevoEstado(): string {
  return randomBytes(16).toString("hex");
}

/**
 * El `state` va **dentro del fragmento**, al lado de `next`: el login usa
 * HashRouter y lee la query del hash, no la de la URL. Puesto afuera, la
 * vuelta falla siempre con «estado» y no hay forma de darse cuenta mirando el
 * código de acá.
 */
export function urlDeIngreso(estado: string): string {
  const parametros = new URLSearchParams({ next: CLAVE_APP, state: estado });
  return `${LOGIN}/#/login?${parametros}`;
}

/**
 * Compara el `state` de la vuelta con el de la cookie.
 *
 * En tiempo constante, y comparando el largo **en bytes** antes: el valor de
 * la vuelta lo escribe cualquiera, y `timingSafeEqual` tira si los buffers
 * miden distinto. Un caracter con tilde mide 1 caracter y 2 bytes, así que
 * medir en caracteres deja pasar un 500.
 */
export function mismoEstado(
  uno?: string | null,
  otro?: string | null,
): boolean {
  if (!uno || !otro) return false;
  const a = Buffer.from(uno, "utf8");
  const b = Buffer.from(otro, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// Consulta del perfil: es la validación del token
// ---------------------------------------------------------------------------

/**
 * El backend a veces no manda el certificado intermedio, y entonces la consulta
 * falla con `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. `CIDITUC_CA_PEM` lo aporta.
 *
 * Se **suma** a las raíces de Node porque la opción `ca` reemplaza el almacén
 * entero: con el PEM solo, el raíz queda sin ancla y falla distinto
 * (`UNABLE_TO_GET_ISSUER_CERT`). Nunca `rejectUnauthorized: false`.
 */
function autoridades(): string[] | undefined {
  const pem = process.env.CIDITUC_CA_PEM?.trim();
  if (!pem) return undefined;
  return [...rootCertificates, pem.replace(/\\n/g, "\n")];
}

function pedirPerfil(
  token: string,
): Promise<{ estado: number; cuerpo: string }> {
  const url = new URL(PERFIL);

  return new Promise((resolver, rechazar) => {
    const pedido = pedirHttps(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: "GET",
        // El token va **pelado**. Con `Bearer ` adelante contesta 401 siempre.
        headers: { Authorization: token, Accept: "application/json" },
        agent: new Agent({ ca: autoridades(), keepAlive: false }),
        timeout: 10_000,
      },
      (respuesta) => {
        let cuerpo = "";
        respuesta.setEncoding("utf8");
        respuesta.on("data", (parte: string) => (cuerpo += parte));
        respuesta.on("end", () =>
          resolver({ estado: respuesta.statusCode ?? 0, cuerpo }),
        );
      },
    );

    pedido.on("timeout", () => pedido.destroy(new Error("TIMEOUT")));
    pedido.on("error", rechazar);
    pedido.end();
  });
}

export interface PersonaCidituc {
  /** Id de la persona en CiDiTuc. */
  id: string | null;
  /** Documento, sólo dígitos. Es la identidad con la que se reconoce la cuenta. */
  documento: string;
  nombre: string | null;
  email: string | null;
}

/**
 * El backend hace `SELECT p.*` sobre MySQL, así que `documento_persona` e
 * `id_persona` pueden llegar como **número**. Exigir string descarta
 * documentos perfectamente válidos.
 */
function texto(valor: unknown): string | null {
  if (typeof valor === "number" && Number.isFinite(valor)) return String(valor);
  if (typeof valor === "string" && valor.trim() !== "") return valor.trim();
  return null;
}

/**
 * De todo lo que trae el perfil —incluye permisos sobre otros sistemas,
 * teléfono, barrio— leemos sólo lo que vamos a usar: lo que no se guarda no se
 * puede filtrar.
 */
// Exportada para poder probarla: es la función que decide si alguien entra y
// con qué documento, y lo hace sobre una respuesta que viene de otro sistema.
export function personaDeRespuesta(cuerpo: unknown): PersonaCidituc | null {
  if (!cuerpo || typeof cuerpo !== "object") return null;

  const envoltorio = cuerpo as Record<string, unknown>;
  const persona = (envoltorio["usuarioSinContraseña"] ??
    envoltorio.user ??
    envoltorio) as Record<string, unknown>;

  const documento = texto(persona.documento_persona)?.replace(/\D/g, "") ?? "";
  if (!/^\d{6,11}$/.test(documento)) return null;

  const nombre =
    [texto(persona.nombre_persona), texto(persona.apellido_persona)]
      .filter(Boolean)
      .join(" ") || null;

  return {
    id: texto(persona.id_persona),
    documento,
    nombre,
    email: texto(persona.email_persona)?.toLowerCase() ?? null,
  };
}

/**
 * La clave con la que se reconoce a una persona entre las cuentas: su DNI, sólo
 * dígitos y sin ceros adelante.
 *
 * CiDiTuc manda el **CUIL** —11 dígitos: el prefijo, el DNI completado con
 * ceros a 8 y el dígito verificador—, pero no está garantizado que lo mande
 * siempre así: en FerIA convivían cuentas con CUIL y un padrón con DNI de 7 u
 * 8 cifras, y comparados tal cual no coincidían nunca (la misma persona
 * terminaba a punto de duplicar su ficha). Sacando la misma clave de los dos
 * lados, quien entró una vez con CUIL y otra con DNI sigue siendo una sola
 * cuenta.
 */
export function claveDeDocumento(documento: string): string {
  const digitos = documento.replace(/\D/g, "");
  const dni = digitos.length === 11 ? digitos.slice(2, 10) : digitos;
  return dni.replace(/^0+/, "");
}

export type MotivoFallo = "sin-perfil" | "token-invalido" | "sin-documento";

export type ResultadoPerfil =
  { ok: true; persona: PersonaCidituc } | { ok: false; motivo: MotivoFallo };

/**
 * Consultar el perfil **es** validar el token: con uno falso o vencido el
 * backend contesta 401.
 *
 * El endpoint es `/usuarios/authStatus`. El `/usuarios/authStatusIA` es de
 * empleados municipales y a un vecino le da 401.
 */
export async function consultarPerfil(token: string): Promise<ResultadoPerfil> {
  let respuesta: { estado: number; cuerpo: string };

  try {
    respuesta = await pedirPerfil(token);
  } catch (causa) {
    // El token nunca va a un log.
    console.error(
      "[cidituc] no se pudo consultar el perfil:",
      (causa as NodeJS.ErrnoException)?.code ?? causa,
    );
    return { ok: false, motivo: "sin-perfil" };
  }

  if (respuesta.estado === 401) return { ok: false, motivo: "token-invalido" };
  if (respuesta.estado < 200 || respuesta.estado >= 300) {
    console.error("[cidituc] el perfil respondió", respuesta.estado);
    return { ok: false, motivo: "sin-perfil" };
  }

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(respuesta.cuerpo);
  } catch {
    return { ok: false, motivo: "sin-perfil" };
  }

  const persona = personaDeRespuesta(cuerpo);
  if (!persona) return { ok: false, motivo: "sin-documento" };

  return { ok: true, persona };
}
