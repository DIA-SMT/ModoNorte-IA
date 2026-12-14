import { readFileSync } from "node:fs";

import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { emitirToken, leerToken } from "@/lib/auth/token";
import {
  demoActual,
  DIAS_MAXIMOS_DE_DEMO,
  estadoDeLaDemo,
  HORAS_DE_ACTIVACION,
  huellaDeLlave,
  laDemoSostieneLaSesion,
  LARGO_MINIMO_DE_LLAVE,
  llaveCoincide,
  mismaHuella,
  venceLaActivacion,
  type EstadoDeLaDemo,
} from "@/lib/demo";
import {
  COMERCIO_DE_DEMO,
  CUENTAS_DE_DEMO,
  esCorreoDeDemo,
  esRolDeDemo,
  ROLES_DE_DEMO,
} from "@/lib/demo-cuentas";
import { llaveDelCamino, resolverEnlaceDeDemo } from "@/lib/demo-enlace";
import { emitirTokenDeDemo, tokenDeDemoVale } from "@/lib/demo-token";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";

/**
 * Accesos de demostración.
 *
 * Esto es una puerta a un panel de ADMIN en producción, así que cada caso de
 * acá es una forma concreta de que esa puerta quede abierta sin querer: una
 * variable sola, una fecha lejana, una fecha vencida, una cookie escrita a
 * mano, un token de otra cosa, una sesión que sobrevive al vencimiento. El
 * antecedente es FerIA, donde un panel de accesos quedó prendido semanas en un
 * deploy.
 */

const SECRETO = "un-secreto-de-prueba-bien-largo-para-hs256";
const LLAVE = "a".repeat(LARGO_MINIMO_DE_LLAVE);
const OTRA_LLAVE = "b".repeat(LARGO_MINIMO_DE_LLAVE);
const AHORA = new Date("2026-12-14T12:00:00-03:00");
const VENCE = "2026-12-21T23:59:00-03:00";
const ENTORNO = { ...process.env };

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

function prendida(): Extract<EstadoDeLaDemo, { existe: true }> {
  const estado = estadoDeLaDemo({ DEMO_LLAVE: LLAVE, DEMO_VENCE: VENCE }, AHORA);
  if (!estado.existe) throw new Error("la demostración de prueba no existe");
  return estado;
}

const APAGADA: EstadoDeLaDemo = { existe: false, motivo: "sin-configurar" };

beforeEach(() => {
  process.env.SESION_SECRETO = SECRETO;
});

afterEach(() => {
  process.env = { ...ENTORNO };
  vi.restoreAllMocks();
});

describe("estadoDeLaDemo: cuándo existe", () => {
  it("existe con las dos variables bien puestas y la fecha cerca", () => {
    const estado = estadoDeLaDemo(
      { DEMO_LLAVE: LLAVE, DEMO_VENCE: VENCE },
      AHORA,
    );

    expect(estado).toEqual({ existe: true, llave: LLAVE, vence: new Date(VENCE) });
  });

  it("sin ninguna variable no existe: es el estado normal del sitio", () => {
    expect(estadoDeLaDemo({}, AHORA)).toEqual(APAGADA);
    expect(estadoDeLaDemo({ DEMO_LLAVE: "", DEMO_VENCE: "  " }, AHORA)).toEqual(
      APAGADA,
    );
  });

  it("con una sola de las dos no existe", () => {
    expect(estadoDeLaDemo({ DEMO_LLAVE: LLAVE }, AHORA)).toEqual({
      existe: false,
      motivo: "incompleta",
    });
    expect(estadoDeLaDemo({ DEMO_VENCE: VENCE }, AHORA)).toEqual({
      existe: false,
      motivo: "incompleta",
    });
  });

  it("con una llave de menos de 32 caracteres no existe", () => {
    expect(
      estadoDeLaDemo({ DEMO_LLAVE: "a".repeat(31), DEMO_VENCE: VENCE }, AHORA),
    ).toEqual({ existe: false, motivo: "llave-corta" });

    // «true», «si», «1»: lo que alguien pondría creyendo que es un interruptor.
    for (const valor of ["true", "si", "1"]) {
      expect(
        estadoDeLaDemo({ DEMO_LLAVE: valor, DEMO_VENCE: VENCE }, AHORA).existe,
      ).toBe(false);
    }
  });

  it("con una llave que no puede viajar en una URL no existe", () => {
    for (const llave of [
      `${"a".repeat(31)}/`,
      `${"a".repeat(31)} b`,
      `${"a".repeat(31)}%`,
      `${"a".repeat(31)}ñ`,
      "a".repeat(257),
    ]) {
      expect(
        estadoDeLaDemo({ DEMO_LLAVE: llave, DEMO_VENCE: VENCE }, AHORA),
      ).toEqual({ existe: false, motivo: "llave-invalida" });
    }
  });

  it("con una fecha que no es ISO con zona no existe", () => {
    for (const fecha of [
      "mañana",
      "2026-12-28",
      // Sin zona: se interpretaría con la hora del servidor.
      "2026-12-28T23:59:00",
      "28/12/2026 23:59",
      "2026-13-45T23:59:00-03:00",
      "1798513140000",
    ]) {
      expect(
        estadoDeLaDemo({ DEMO_LLAVE: LLAVE, DEMO_VENCE: fecha }, AHORA),
      ).toEqual({ existe: false, motivo: "fecha-invalida" });
    }
  });

  it("acepta la zona escrita como Z y los segundos opcionales", () => {
    for (const fecha of ["2026-12-20T02:59:00Z", "2026-12-20T23:59-03:00"]) {
      expect(
        estadoDeLaDemo({ DEMO_LLAVE: LLAVE, DEMO_VENCE: fecha }, AHORA).existe,
      ).toBe(true);
    }
  });

  it("vencida no existe, ni un milisegundo después", () => {
    const vence = new Date(VENCE);

    expect(
      estadoDeLaDemo(
        { DEMO_LLAVE: LLAVE, DEMO_VENCE: VENCE },
        new Date(vence.getTime() - 1),
      ).existe,
    ).toBe(true);

    for (const ahora of [vence, new Date(vence.getTime() + 1)]) {
      expect(
        estadoDeLaDemo({ DEMO_LLAVE: LLAVE, DEMO_VENCE: VENCE }, ahora),
      ).toEqual({ existe: false, motivo: "vencida" });
    }
  });

  it("con la fecha a más de 31 días se considera apagada", () => {
    const justo = new Date(AHORA.getTime() + DIAS_MAXIMOS_DE_DEMO * DIA);
    const pasada = new Date(justo.getTime() + 60 * 1000);

    expect(
      estadoDeLaDemo(
        { DEMO_LLAVE: LLAVE, DEMO_VENCE: justo.toISOString() },
        AHORA,
      ).existe,
    ).toBe(true);

    expect(
      estadoDeLaDemo(
        { DEMO_LLAVE: LLAVE, DEMO_VENCE: pasada.toISOString() },
        AHORA,
      ),
    ).toEqual({ existe: false, motivo: "demasiado-lejos" });

    // «La pongo a fin del año que viene y listo».
    expect(
      estadoDeLaDemo(
        { DEMO_LLAVE: LLAVE, DEMO_VENCE: "2027-12-31T23:59:00-03:00" },
        AHORA,
      ).existe,
    ).toBe(false);
  });

  it("una fecha lejana se prende sola cuando faltan 31 días, y eso está bien", () => {
    // No es un agujero: es la misma regla mirada desde el otro lado. Queda
    // escrito para que nadie se sorprenda.
    const env = { DEMO_LLAVE: LLAVE, DEMO_VENCE: "2027-03-01T00:00:00-03:00" };

    expect(estadoDeLaDemo(env, AHORA).existe).toBe(false);
    expect(
      estadoDeLaDemo(env, new Date("2027-02-15T00:00:00-03:00")).existe,
    ).toBe(true);
  });
});

describe("demoActual: el entorno del proceso", () => {
  it("sin variables no existe y no escribe nada en el log", () => {
    delete process.env.DEMO_LLAVE;
    delete process.env.DEMO_VENCE;
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(demoActual(AHORA).existe).toBe(false);
    expect(aviso).not.toHaveBeenCalled();
  });

  it("lee las dos variables y se evalúa en cada llamada", () => {
    process.env.DEMO_LLAVE = LLAVE;
    process.env.DEMO_VENCE = VENCE;
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(demoActual(AHORA).existe).toBe(true);
    // El mismo proceso, sin reiniciar, una vez pasada la fecha.
    expect(demoActual(new Date("2026-12-22T00:00:00-03:00")).existe).toBe(false);
  });

  it("con la fecha demasiado lejos avisa en el log, sin escribir la llave", () => {
    process.env.DEMO_LLAVE = LLAVE;
    process.env.DEMO_VENCE = "2027-12-31T23:59:00-03:00";
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(demoActual(AHORA).existe).toBe(false);
    // Otra vez enseguida: no repite el aviso en cada petición.
    expect(demoActual(new Date(AHORA.getTime() + 1000)).existe).toBe(false);

    expect(aviso).toHaveBeenCalledTimes(1);
    const texto = String(aviso.mock.calls[0]?.[0]);
    expect(texto).toContain("APAGADA");
    expect(texto).toContain("31 días");
    expect(texto).not.toContain(LLAVE);
  });
});

describe("comparar la llave", () => {
  it("acepta la llave exacta y nada más", async () => {
    expect(await llaveCoincide(LLAVE, LLAVE)).toBe(true);

    for (const candidata of [
      "",
      OTRA_LLAVE,
      LLAVE.slice(0, -1),
      `${LLAVE}a`,
      LLAVE.toUpperCase(),
      "x".repeat(5000),
    ]) {
      expect(await llaveCoincide(candidata, LLAVE)).toBe(false);
    }
  });

  it("mismaHuella no se cae con largos distintos", () => {
    expect(mismaHuella("abc", "abc")).toBe(true);
    expect(mismaHuella("abc", "abd")).toBe(false);
    expect(mismaHuella("abc", "abcd")).toBe(false);
    expect(mismaHuella("", "")).toBe(true);
  });

  it("la huella no es la llave ni la contiene", async () => {
    const huella = await huellaDeLlave(LLAVE);

    expect(huella).toMatch(/^[0-9a-f]{64}$/);
    expect(huella).not.toContain(LLAVE.slice(0, 8));
    expect(await huellaDeLlave(OTRA_LLAVE)).not.toBe(huella);
  });
});

describe("la activación de un navegador", () => {
  it("dura doce horas, o lo que le quede a la demostración si es menos", () => {
    const lejos = new Date(AHORA.getTime() + 5 * DIA);
    const cerca = new Date(AHORA.getTime() + 2 * HORA);

    expect(venceLaActivacion(lejos, AHORA)).toEqual(
      new Date(AHORA.getTime() + HORAS_DE_ACTIVACION * HORA),
    );
    expect(venceLaActivacion(cerca, AHORA)).toEqual(cerca);
  });

  it("el token vale hasta su vencimiento y ni un segundo más", async () => {
    const huella = await huellaDeLlave(LLAVE);
    const vence = new Date(AHORA.getTime() + HORA);
    const token = await emitirTokenDeDemo({ huella, vence, ahora: AHORA });

    expect(await tokenDeDemoVale(token, huella, AHORA)).toBe(true);
    expect(
      await tokenDeDemoVale(token, huella, new Date(vence.getTime() - 1000)),
    ).toBe(true);
    expect(
      await tokenDeDemoVale(token, huella, new Date(vence.getTime() + 1000)),
    ).toBe(false);
  });

  it("cambiar la llave invalida las activaciones dadas con la anterior", async () => {
    const vence = new Date(AHORA.getTime() + HORA);
    const token = await emitirTokenDeDemo({
      huella: await huellaDeLlave(LLAVE),
      vence,
      ahora: AHORA,
    });

    expect(
      await tokenDeDemoVale(token, await huellaDeLlave(OTRA_LLAVE), AHORA),
    ).toBe(false);
  });

  it("rechaza lo que no firmamos, lo ausente y lo manipulado", async () => {
    const huella = await huellaDeLlave(LLAVE);
    const vence = new Date(AHORA.getTime() + HORA);
    const token = await emitirTokenDeDemo({ huella, vence, ahora: AHORA });

    for (const valor of [undefined, null, "", "1", "true", "a.b.c"]) {
      expect(await tokenDeDemoVale(valor, huella, AHORA)).toBe(false);
    }

    const partes = token.split(".");
    const manipulado = [partes[0], partes[1], `${partes[2]}x`].join(".");
    expect(await tokenDeDemoVale(manipulado, huella, AHORA)).toBe(false);

    const ajeno = await new SignJWT({ llave: huella })
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("mercado-demo")
      .setExpirationTime(vence)
      .sign(new TextEncoder().encode("otro-secreto-igual-de-largo-pero-ajeno"));
    expect(await tokenDeDemoVale(ajeno, huella, AHORA)).toBe(false);
  });

  it("rechaza un token sin vencimiento aunque esté bien firmado", async () => {
    const huella = await huellaDeLlave(LLAVE);
    const eterno = await new SignJWT({ llave: huella })
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("mercado-demo")
      .sign(new TextEncoder().encode(SECRETO));

    expect(await tokenDeDemoVale(eterno, huella, AHORA)).toBe(false);
  });

  it("sin SESION_SECRETO no vale nada, y no lanza", async () => {
    const huella = await huellaDeLlave(LLAVE);
    const token = await emitirTokenDeDemo({
      huella,
      vence: new Date(AHORA.getTime() + HORA),
      ahora: AHORA,
    });

    delete process.env.SESION_SECRETO;
    expect(await tokenDeDemoVale(token, huella, AHORA)).toBe(false);
  });
});

describe("un token de demostración no es una sesión, ni al revés", () => {
  it("la cookie de demostración copiada a la de sesión no abre nada", async () => {
    const token = await emitirTokenDeDemo({
      huella: await huellaDeLlave(LLAVE),
      vence: new Date(Date.now() + HORA),
    });

    expect(await leerToken(token)).toBeNull();
  });

  it("ni siquiera si alguien le agregara cuenta y rol con el mismo secreto", async () => {
    // No hay código que emita esto; es la red de abajo: un token con
    // propósito no es una sesión, traiga lo que traiga.
    const hibrido = await new SignJWT({ rol: "ADMIN" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
      .setAudience("mercado-demo")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(SECRETO));

    expect(await leerToken(hibrido)).toBeNull();
    expect(
      await tokenDeDemoVale(hibrido, await huellaDeLlave(LLAVE), new Date()),
    ).toBe(false);
  });

  it("una sesión —ni la de un ADMIN— no activa la demostración", async () => {
    const sesion = await emitirToken(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "ADMIN",
    );

    expect(await leerToken(sesion)).not.toBeNull();
    expect(
      await tokenDeDemoVale(sesion, await huellaDeLlave(LLAVE), new Date()),
    ).toBe(false);
  });
});

describe("el enlace /demo/<llave>", () => {
  function sinTope() {
    return crearLimiteDeRitmo({ ventanaMs: 60_000, maximo: 1000 });
  }

  function pedido(cambios: Partial<Parameters<typeof resolverEnlaceDeDemo>[0]>) {
    return resolverEnlaceDeDemo({
      metodo: "GET",
      pathname: `/demo/${LLAVE}`,
      origen: "203.0.113.7",
      estado: prendida(),
      ahora: AHORA,
      superaTope: sinTope(),
      ...cambios,
    });
  }

  it("sólo reconoce /demo/<un tramo>", () => {
    expect(llaveDelCamino(`/demo/${LLAVE}`)).toBe(LLAVE);
    expect(llaveDelCamino("/demo/algo.png")).toBe("algo.png");

    for (const ruta of [
      "/demo",
      "/demo/",
      `/demo/${LLAVE}/otra`,
      `/demostracion/${LLAVE}`,
      `/x/demo/${LLAVE}`,
      "/ingresar",
    ]) {
      expect(llaveDelCamino(ruta)).toBeNull();
    }
  });

  it("con la llave buena da una activación que vale", async () => {
    const activacion = await pedido({});

    expect(activacion).not.toBeNull();
    expect(activacion?.maxAge).toBe(HORAS_DE_ACTIVACION * 60 * 60);
    expect(
      await tokenDeDemoVale(
        activacion?.token,
        await huellaDeLlave(LLAVE),
        AHORA,
      ),
    ).toBe(true);
    // La llave no viaja en la cookie.
    expect(activacion?.token).not.toContain(LLAVE);
    const cuerpo = Buffer.from(
      activacion?.token.split(".")[1] ?? "",
      "base64url",
    ).toString("utf8");
    expect(cuerpo).not.toContain(LLAVE);
  });

  it("la cookie no dura más que la demostración", async () => {
    const estado = estadoDeLaDemo(
      {
        DEMO_LLAVE: LLAVE,
        DEMO_VENCE: new Date(AHORA.getTime() + 30 * 60 * 1000).toISOString(),
      },
      AHORA,
    );

    expect((await pedido({ estado }))?.maxAge).toBe(30 * 60);
  });

  it("con la llave equivocada no pasa nada", async () => {
    for (const pathname of [
      `/demo/${OTRA_LLAVE}`,
      "/demo/llave-equivocada",
      `/demo/${LLAVE}x`,
      `/demo/${LLAVE}/`,
      `/demo/${LLAVE}/ingresar`,
    ]) {
      expect(await pedido({ pathname })).toBeNull();
    }
  });

  it("con la demostración apagada, vencida o lejana, ni la llave buena sirve", async () => {
    const estados: EstadoDeLaDemo[] = [
      APAGADA,
      estadoDeLaDemo(
        { DEMO_LLAVE: LLAVE, DEMO_VENCE: "2026-12-01T00:00:00-03:00" },
        AHORA,
      ),
      estadoDeLaDemo(
        { DEMO_LLAVE: LLAVE, DEMO_VENCE: "2027-06-01T00:00:00-03:00" },
        AHORA,
      ),
    ];

    for (const estado of estados) {
      expect(estado.existe).toBe(false);
      expect(await pedido({ estado })).toBeNull();
    }
  });

  it("sólo con GET", async () => {
    for (const metodo of ["HEAD", "POST", "PUT", "OPTIONS"]) {
      expect(await pedido({ metodo })).toBeNull();
    }
  });

  it("pasado el tope, ni la llave buena: y el tope cuenta por origen", async () => {
    const superaTope = crearLimiteDeRitmo({ ventanaMs: 60_000, maximo: 3 });

    for (let i = 0; i < 3; i++) {
      expect(
        await pedido({ superaTope, pathname: "/demo/intento" }),
      ).toBeNull();
    }

    // El cuarto, con la llave correcta, desde el mismo origen: nada.
    expect(await pedido({ superaTope })).toBeNull();
    // Desde otro origen sí.
    expect(await pedido({ superaTope, origen: "198.51.100.9" })).not.toBeNull();
  });

  it("lo que no es un enlace de demostración no gasta el tope", async () => {
    const superaTope = vi.fn(() => false);

    await pedido({ superaTope, pathname: "/beneficios" });
    await pedido({ superaTope, metodo: "POST" });
    await pedido({ superaTope, estado: APAGADA });

    expect(superaTope).not.toHaveBeenCalled();
  });
});

describe("las cuentas de demostración", () => {
  it("son tres, una por rol, con los correos y nombres acordados", () => {
    expect(ROLES_DE_DEMO).toEqual(["VECINO", "COMERCIANTE", "ADMIN"]);

    expect(CUENTAS_DE_DEMO.VECINO).toMatchObject({
      email: "demo-vecino@demo.invalid",
      nombre: "Vecina de demostración",
    });
    expect(CUENTAS_DE_DEMO.COMERCIANTE).toMatchObject({
      email: "demo-comerciante@demo.invalid",
      nombre: "Comerciante de demostración",
    });
    expect(CUENTAS_DE_DEMO.ADMIN).toMatchObject({
      email: "demo-admin@demo.invalid",
      nombre: "Administración de demostración",
    });
    expect(COMERCIO_DE_DEMO).toEqual({
      slug: "demo-local",
      nombre: "Local de demostración",
    });
  });

  it("cada entrada dice el rol de su clave, y todos los correos son .invalid", () => {
    for (const rol of ROLES_DE_DEMO) {
      expect(CUENTAS_DE_DEMO[rol].rol).toBe(rol);
      // `.invalid` es lo que impide engancharlas por CiDiTuc.
      expect(CUENTAS_DE_DEMO[rol].email).toMatch(/@demo\.invalid$/);
      expect(CUENTAS_DE_DEMO[rol].email).toBe(
        CUENTAS_DE_DEMO[rol].email.toLowerCase(),
      );
    }
  });

  it("reconoce sus correos, y sólo ésos", () => {
    for (const rol of ROLES_DE_DEMO) {
      expect(esCorreoDeDemo(CUENTAS_DE_DEMO[rol].email)).toBe(true);
    }
    expect(esCorreoDeDemo("DEMO-Admin@demo.invalid ")).toBe(true);

    for (const correo of [
      "",
      "admin@smt.gob.ar",
      "admin@ejemplo.invalid",
      "otro@demo.invalid",
      "demo-admin@demo.invalid.ar",
      "xdemo-admin@demo.invalid",
    ]) {
      expect(esCorreoDeDemo(correo)).toBe(false);
    }
  });

  it("el script que las crea usa esta misma definición, no una copia", () => {
    // Si `prisma/cuentas-demo.ts` escribiera los correos por su cuenta, podría
    // crear una cuenta ADMIN que la aplicación no reconoce como de
    // demostración: una que no muere con la demostración ni lleva la marca.
    const script = readFileSync("prisma/cuentas-demo.ts", "utf8");

    expect(script).toContain('from "../src/lib/demo-cuentas"');
    expect(script).not.toContain("@demo.invalid");
    expect(script).not.toContain(`"${COMERCIO_DE_DEMO.slug}"`);
    for (const rol of ROLES_DE_DEMO) {
      expect(script).not.toContain(CUENTAS_DE_DEMO[rol].nombre);
    }
  });

  it("y esa definición no importa nada: tsx la carga sin los alias", () => {
    const definicion = readFileSync("src/lib/demo-cuentas.ts", "utf8");
    expect(definicion).not.toMatch(/^import /m);
  });

  it("el rol que llega en el formulario tiene que ser uno de la lista", () => {
    for (const rol of ROLES_DE_DEMO) expect(esRolDeDemo(rol)).toBe(true);

    for (const valor of ["admin", "SUPERADMIN", "", null, undefined, 1, {}]) {
      expect(esRolDeDemo(valor)).toBe(false);
    }
  });
});

describe("las sesiones de demostración mueren con la demostración", () => {
  const vencida = estadoDeLaDemo(
    { DEMO_LLAVE: LLAVE, DEMO_VENCE: "2026-12-01T00:00:00-03:00" },
    AHORA,
  );
  const lejana = estadoDeLaDemo(
    { DEMO_LLAVE: LLAVE, DEMO_VENCE: "2027-06-01T00:00:00-03:00" },
    AHORA,
  );

  it("mientras la demostración existe y el navegador está activado, valen", () => {
    for (const rol of ROLES_DE_DEMO) {
      expect(
        laDemoSostieneLaSesion(CUENTAS_DE_DEMO[rol].email, prendida(), true),
      ).toBe(true);
    }
  });

  it("apagada, vencida o con la fecha lejana, dejan de valer", () => {
    for (const estado of [APAGADA, vencida, lejana]) {
      for (const rol of ROLES_DE_DEMO) {
        for (const activado of [true, false]) {
          expect(
            laDemoSostieneLaSesion(
              CUENTAS_DE_DEMO[rol].email,
              estado,
              activado,
            ),
          ).toBe(false);
        }
      }
    }
  });

  it("sin la activación del navegador tampoco valen, aunque la demostración exista", () => {
    // El caso de la sesión que «resucita»: un token de la demostración
    // anterior, mantenido vivo, el día que se prende una nueva con otra
    // llave. Y el del enlace filtrado, después de cambiar la llave.
    for (const rol of ROLES_DE_DEMO) {
      expect(
        laDemoSostieneLaSesion(CUENTAS_DE_DEMO[rol].email, prendida(), false),
      ).toBe(false);
    }
  });

  it("a una cuenta común no le cambia nada", () => {
    for (const estado of [APAGADA, vencida, lejana, prendida()]) {
      for (const activado of [true, false]) {
        expect(
          laDemoSostieneLaSesion("alguien@smt.gob.ar", estado, activado),
        ).toBe(true);
        expect(
          laDemoSostieneLaSesion("admin@ejemplo.invalid", estado, activado),
        ).toBe(true);
      }
    }
  });
});
