import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { NOMBRE_COOKIE } from "@/lib/auth/cookie";
import { tokenSigueValiendo } from "@/lib/auth/sesion";
import { DURACION_SEGUNDOS, emitirToken, leerToken } from "@/lib/auth/token";
import { config, middleware } from "@/middleware";
import { SignJWT } from "jose";

/**
 * La primera barrera: quién llega a cada panel.
 *
 * El middleware decide con el token y sin consultar la base, así que un rol que
 * cambió hace un minuto puede venir viejo. Eso está contemplado —`session.ts`
 * vuelve a verificar y redirige— pero no es excusa para que esta capa se
 * equivoque: es la que evita que `/admin` ni se renderice para quien no
 * corresponde.
 */

const SECRETO = "un-secreto-de-prueba-bien-largo-para-hs256";
const ENTORNO = { ...process.env };
const USUARIO = "11111111-1111-1111-1111-111111111111";

type Rol = "ADMIN" | "COMERCIANTE" | "VECINO";

beforeEach(() => {
  process.env.SESION_SECRETO = SECRETO;
});

afterEach(() => {
  process.env = { ...ENTORNO };
});

/** Arma una petición a `ruta`, opcionalmente con sesión de ese rol. */
async function pedir(
  ruta: string,
  rol?: Rol,
  opciones: { metodo?: string; token?: string } = {},
): Promise<Response> {
  const peticion = new NextRequest(new URL(`https://mercado.test${ruta}`), {
    method: opciones.metodo ?? "GET",
  });

  const token = opciones.token ?? (rol ? await emitirToken(USUARIO, rol) : null);
  if (token) peticion.cookies.set(NOMBRE_COOKIE, token);

  return middleware(peticion);
}

/** A dónde manda una respuesta de redirección, sin el dominio. */
function destino(respuesta: Response): string | null {
  const url = respuesta.headers.get("location");
  return url ? new URL(url).pathname + new URL(url).search : null;
}

/** Un token bien firmado pero emitido hace `segundos`. */
async function tokenViejo(rol: Rol, segundos: number): Promise<string> {
  const emitido = Math.floor(Date.now() / 1000) - segundos;
  return new SignJWT({ rol })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(USUARIO)
    .setIssuedAt(emitido)
    .setExpirationTime(emitido + DURACION_SEGUNDOS)
    .sign(new TextEncoder().encode(SECRETO));
}

describe("sin sesión", () => {
  it("manda al ingreso y se acuerda de a dónde iba", async () => {
    const respuesta = await pedir("/admin/comercios?estado=PENDIENTE");

    expect(destino(respuesta)).toBe(
      "/ingresar?volverA=%2Fadmin%2Fcomercios%3Festado%3DPENDIENTE",
    );
  });

  it("también desde el panel del comerciante y desde mis cupones", async () => {
    expect(destino(await pedir("/negocios/panel/cupones"))).toBe(
      "/ingresar?volverA=%2Fnegocios%2Fpanel%2Fcupones",
    );
    expect(destino(await pedir("/mis-cupones"))).toBe(
      "/ingresar?volverA=%2Fmis-cupones",
    );
  });

  it("y desde el alta de un comercio, que pide sesión aunque no pida rol", async () => {
    expect(destino(await pedir("/negocios/alta"))).toBe(
      "/ingresar?volverA=%2Fnegocios%2Falta",
    );
  });

  it("y desde el cambio de clave", async () => {
    expect(destino(await pedir("/cuenta/clave"))).toBe(
      "/ingresar?volverA=%2Fcuenta%2Fclave",
    );
  });

  it("deja ver el ingreso y todo lo público", async () => {
    for (const ruta of ["/ingresar", "/", "/beneficios", "/negocios", "/datos"]) {
      expect(destino(await pedir(ruta))).toBeNull();
    }
  });
});

describe("con sesión de vecino", () => {
  it("entra a sus cupones y al alta de un comercio", async () => {
    expect(destino(await pedir("/mis-cupones", "VECINO"))).toBeNull();
    expect(destino(await pedir("/negocios/alta", "VECINO"))).toBeNull();
  });

  it("NO entra a ninguno de los dos paneles", async () => {
    expect(destino(await pedir("/admin", "VECINO"))).toBe("/beneficios");
    expect(destino(await pedir("/admin/comercios", "VECINO"))).toBe("/beneficios");
    expect(destino(await pedir("/negocios/panel", "VECINO"))).toBe("/beneficios");
  });

  it("si ya está adentro, el ingreso lo devuelve a los beneficios", async () => {
    expect(destino(await pedir("/ingresar", "VECINO"))).toBe("/beneficios");
  });
});

describe("con sesión de comerciante", () => {
  it("entra a su panel, y a lo que sólo pide sesión", async () => {
    expect(destino(await pedir("/negocios/panel", "COMERCIANTE"))).toBeNull();
    expect(destino(await pedir("/negocios/panel/cupones", "COMERCIANTE"))).toBeNull();
    expect(destino(await pedir("/mis-cupones", "COMERCIANTE"))).toBeNull();
  });

  it("NO entra al panel municipal", async () => {
    // El caso que importa: un comerciante no puede aprobar comercios —el suyo,
    // por ejemplo— ni levantarle la pausa a un cupón, y esto lo frena antes de
    // que la página se renderice.
    expect(destino(await pedir("/admin", "COMERCIANTE"))).toBe("/negocios/panel");
    expect(destino(await pedir("/admin/comercios", "COMERCIANTE"))).toBe(
      "/negocios/panel",
    );
  });

  it("si ya está adentro, el ingreso lo devuelve a su panel", async () => {
    expect(destino(await pedir("/ingresar", "COMERCIANTE"))).toBe("/negocios/panel");
  });
});

describe("con sesión municipal", () => {
  it("entra al panel de administración", async () => {
    expect(destino(await pedir("/admin/comercios", "ADMIN"))).toBeNull();
  });

  it("no entra al panel del comerciante, que no es suyo", async () => {
    expect(destino(await pedir("/negocios/panel", "ADMIN"))).toBe("/admin");
  });

  it("si ya está adentro, el ingreso lo devuelve a su panel", async () => {
    expect(destino(await pedir("/ingresar", "ADMIN"))).toBe("/admin");
  });
});

describe("el cambio de clave", () => {
  it("lo abre cualquier rol con sesión", async () => {
    for (const rol of ["VECINO", "COMERCIANTE", "ADMIN"] as const) {
      expect(destino(await pedir("/cuenta/clave", rol))).toBeNull();
    }
  });
});

describe("la página pública de negocios", () => {
  it("la ve cualquiera, con el rol que sea y sin rol", async () => {
    // `/negocios` es pública aunque `/negocios/panel` no lo sea.
    expect(destino(await pedir("/negocios"))).toBeNull();
    expect(destino(await pedir("/negocios", "VECINO"))).toBeNull();
    expect(destino(await pedir("/negocios", "ADMIN"))).toBeNull();
  });
});

describe("sesión que una página dio por vencida", () => {
  it("borra la cookie y deja ver el ingreso, en vez de rebotar al panel", async () => {
    // Token bien firmado, pero la cuenta se borró o se le revocaron las
    // sesiones: la página manda acá con la marca. Sin ella, el middleware
    // devolvería a /admin y la página de nuevo a /ingresar, sin fin.
    const respuesta = await pedir("/ingresar?sesion=vencida", "ADMIN");

    expect(destino(respuesta)).toBeNull();
    const cookie = respuesta.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${NOMBRE_COOKIE}=;`);
    expect(cookie).toContain("Max-Age=0");
  });

  it("sin la marca exacta, el ingreso sigue devolviendo al panel", async () => {
    expect(destino(await pedir("/ingresar?sesion=otra", "ADMIN"))).toBe("/admin");
  });
});

describe("renovación deslizante", () => {
  const MAS_DE_LA_MITAD = DURACION_SEGUNDOS / 2 + 60;

  it("no renueva un token recién emitido", async () => {
    const respuesta = await pedir("/beneficios", "VECINO");
    expect(respuesta.headers.get("set-cookie")).toBeNull();
  });

  it("renueva pasada la mitad de la vida, también en una página pública", async () => {
    // Un vecino casi no pisa rutas protegidas: si sólo se renovara ahí, se le
    // caería la sesión a los tres días aunque entre todos los días.
    const token = await tokenViejo("VECINO", MAS_DE_LA_MITAD);
    const respuesta = await pedir("/beneficios", undefined, { token });

    const cookie = respuesta.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${NOMBRE_COOKIE}=`);
    expect(cookie).not.toContain(token);
    expect(cookie).toContain("HttpOnly");
  });

  it("el token renovado no esquiva una revocación anterior", async () => {
    // Quien se quedó con un token revocado (la dueña cambió la contraseña hace
    // una hora) pide cualquier página: el middleware, que no consulta la base,
    // le renueva el token. El nuevo tiene que seguir diciendo cuándo empezó la
    // sesión, para que `session.ts` lo siga rechazando.
    const token = await tokenViejo("COMERCIANTE", MAS_DE_LA_MITAD);
    const original = await leerToken(token);
    const respuesta = await pedir("/beneficios", undefined, { token });

    const cookie = respuesta.headers.get("set-cookie") ?? "";
    const renovado = await leerToken(
      new RegExp(`${NOMBRE_COOKIE}=([^;]+)`).exec(cookie)?.[1],
    );

    expect(renovado).not.toBeNull();
    expect(renovado?.emitidoEn.getTime()).toBeGreaterThan(
      original?.emitidoEn.getTime() ?? Infinity,
    );
    expect(renovado?.iniciadaEn.getTime()).toBe(original?.iniciadaEn.getTime());

    const revocadaHaceUnaHora = new Date(Date.now() - 60 * 60 * 1000);
    expect(tokenSigueValiendo(renovado!, revocadaHaceUnaHora)).toBe(false);
  });

  it("NO renueva en un POST, para no pelearse con «cerrar sesión»", async () => {
    // Una Server Action es un POST a la misma página. Si se renovara acá, la
    // respuesta llevaría el token nuevo y el borrado de la acción a la vez.
    const token = await tokenViejo("VECINO", MAS_DE_LA_MITAD);
    const respuesta = await pedir("/beneficios", undefined, {
      token,
      metodo: "POST",
    });

    expect(respuesta.headers.get("set-cookie")).toBeNull();
  });
});

describe("tokens que no sirven", () => {
  it("un token manipulado es lo mismo que no tener sesión", async () => {
    const token = await emitirToken(USUARIO, "ADMIN");
    const [c, cuerpo, f] = token.split(".");
    const alterado = `${c}.${cuerpo?.slice(0, -2)}XX.${f}`;

    expect(destino(await pedir("/admin", undefined, { token: alterado }))).toContain(
      "/ingresar",
    );
  });

  it("un token firmado con otro secreto tampoco entra", async () => {
    const token = await emitirToken(USUARIO, "ADMIN");
    process.env.SESION_SECRETO = "otro-secreto-igual-de-largo-pero-distinto";

    expect(destino(await pedir("/admin", undefined, { token }))).toContain(
      "/ingresar",
    );
  });

  it("un token con un rol de otra plataforma tampoco", async () => {
    // «VENDEDOR» es el rol de FerIA. Aunque los dos sitios compartieran el
    // secreto por un descuido, un token de allá no abre nada acá.
    const ajeno = await new SignJWT({ rol: "VENDEDOR" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(USUARIO)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(SECRETO));

    expect(destino(await pedir("/negocios/panel", undefined, { token: ajeno }))).toContain(
      "/ingresar",
    );
  });

  it("sin SESION_SECRETO no entra nadie, en vez de entrar cualquiera", async () => {
    const token = await emitirToken(USUARIO, "ADMIN");
    delete process.env.SESION_SECRETO;

    // Falla cerrado: una configuración incompleta deja a todos afuera y no a
    // todos adentro.
    expect(destino(await pedir("/admin", undefined, { token }))).toContain(
      "/ingresar",
    );
  });
});

describe("a qué peticiones se aplica", () => {
  // Next compila el `matcher` a una expresión regular anclada; acá se arma la
  // misma para probar el patrón sin levantar el servidor.
  const patron = new RegExp(`^${config.matcher[0]}$`);
  const aplica = (ruta: string) => patron.test(ruta);

  it("corre en las páginas", () => {
    for (const ruta of [
      "/",
      "/beneficios",
      "/negocios",
      "/negocios/panel/cupones",
      "/admin",
      "/mis-cupones",
      "/ingresar",
    ]) {
      expect(aplica(ruta), ruta).toBe(true);
    }
  });

  it("no corre en los archivos de Next, las fotos ni los estáticos", () => {
    for (const ruta of [
      "/_next/static/chunks/main.js",
      "/_next/image",
      "/mercado/fachada-1939.webp",
      "/mercado/2026/patio.jpg",
      "/archivos/comercios/abc.webp",
      "/logo.png",
      "/icon.png",
      "/apple-icon.png",
      "/favicon.ico",
    ]) {
      expect(aplica(ruta), ruta).toBe(false);
    }
  });

  it("no corre en la ida y vuelta de CiDiTuc", () => {
    // La vuelta abre una sesión: renovar ahí la anterior dejaría dos cookies
    // de sesión distintas en la misma respuesta.
    expect(aplica("/auth/cidituc/ingresar")).toBe(false);
    expect(aplica("/auth/cidituc/callback")).toBe(false);
  });
});
