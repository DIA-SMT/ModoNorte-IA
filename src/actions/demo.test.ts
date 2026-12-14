import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `ingresarComoDemo`, llamada a mano.
 *
 * Una Server Action es un `POST` que arma cualquiera con la cabecera
 * `Next-Action`: que los botones no se le dibujen a alguien no le impide
 * llamarla. Estas pruebas la llaman en cada situación en la que tiene que
 * negarse y miran lo único que importa: que **no abra una sesión**.
 *
 * No hay base ni navegador: la cookie, las cabeceras, la base y la escritura
 * de la sesión son dobles. La demostración, la firma de la cookie y la lista
 * de roles son las de verdad.
 */

const dobles = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  escritas: [] as Array<Record<string, unknown>>,
  origen: "203.0.113.1",
  findFirst: vi.fn(),
  abrirSesion: vi.fn(),
}));

/** `redirect()` corta lanzando; acá lanza algo que se puede mirar. */
class Redireccion extends Error {
  constructor(public destino: string) {
    super(`redirect:${destino}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Redireccion(destino);
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nombre: string) =>
      dobles.cookies.has(nombre)
        ? { name: nombre, value: dobles.cookies.get(nombre) }
        : undefined,
    set: (opciones: Record<string, unknown>) => {
      dobles.escritas.push(opciones);
    },
  }),
  headers: async () => ({
    get: (nombre: string) => (nombre === "x-real-ip" ? dobles.origen : null),
  }),
}));

vi.mock("@/lib/db", () => ({
  prisma: { usuario: { findFirst: dobles.findFirst } },
}));

vi.mock("@/lib/auth/sesion", () => ({ abrirSesion: dobles.abrirSesion }));

import { ingresarComoDemo, quitarDemoDeEsteNavegador } from "@/actions/demo";
import { emitirToken } from "@/lib/auth/token";
import { huellaDeLlave } from "@/lib/demo";
import { CUENTAS_DE_DEMO } from "@/lib/demo-cuentas";
import { COOKIE_DEMO } from "@/lib/demo-enlace";
import { emitirTokenDeDemo } from "@/lib/demo-token";

const SECRETO = "un-secreto-de-prueba-bien-largo-para-hs256";
const LLAVE = "c".repeat(40);
const OTRA_LLAVE = "d".repeat(40);
const CUENTA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ENTORNO = { ...process.env };
const HORA = 60 * 60 * 1000;

let numeroDeOrigen = 1;

function enHoras(horas: number): string {
  return new Date(Date.now() + horas * HORA).toISOString();
}

async function activarNavegador(llave = LLAVE, horas = 1): Promise<void> {
  dobles.cookies.set(
    COOKIE_DEMO,
    await emitirTokenDeDemo({
      huella: await huellaDeLlave(llave),
      vence: new Date(Date.now() + horas * HORA),
    }),
  );
}

function pedido(rol: string | null): FormData {
  const datos = new FormData();
  if (rol !== null) datos.set("rol", rol);
  return datos;
}

/** Llama a la acción y devuelve a dónde redirigió. */
async function destinoDe(accion: Promise<void>): Promise<string> {
  try {
    await accion;
  } catch (error) {
    if (error instanceof Redireccion) return error.destino;
    throw error;
  }
  throw new Error("la acción no redirigió");
}

beforeEach(() => {
  vi.clearAllMocks();
  dobles.cookies.clear();
  dobles.escritas.length = 0;
  // Cada prueba viene de una dirección distinta: el tope de ritmo vive en la
  // memoria del módulo y no tiene que mezclar unas con otras.
  dobles.origen = `203.0.113.${numeroDeOrigen++}`;
  dobles.findFirst.mockResolvedValue({ id: CUENTA });

  process.env.SESION_SECRETO = SECRETO;
  process.env.DEMO_LLAVE = LLAVE;
  process.env.DEMO_VENCE = enHoras(48);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  process.env = { ...ENTORNO };
  vi.restoreAllMocks();
});

describe("con la demostración prendida y el navegador activado", () => {
  it.each([
    ["VECINO", "/beneficios"],
    ["COMERCIANTE", "/negocios/panel"],
    ["ADMIN", "/admin"],
  ] as const)("%s entra a su cuenta y va a %s", async (rol, destino) => {
    await activarNavegador();

    expect(await destinoDe(ingresarComoDemo(pedido(rol)))).toBe(destino);
    expect(dobles.abrirSesion).toHaveBeenCalledExactlyOnceWith(CUENTA, rol);

    // La cuenta se busca por su correo fijo, con ese rol y **sin contraseña**.
    expect(dobles.findFirst).toHaveBeenCalledExactlyOnceWith({
      where: {
        email: CUENTAS_DE_DEMO[rol].email,
        rol,
        passwordHash: null,
      },
      select: { id: true },
    });
  });

  it("si la cuenta no está, o alguien le puso clave o le cambió el rol, no entra", async () => {
    await activarNavegador();
    dobles.findFirst.mockResolvedValue(null);

    expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe(
      "/ingresar?demo=sin-cuentas",
    );
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });

  it("si la base no responde, avisa en vez de romper, y no abre nada", async () => {
    await activarNavegador();
    dobles.findFirst.mockRejectedValue(new Error("Can't reach database server"));

    expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe(
      "/ingresar?demo=error",
    );
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });

  it("un rol que no está en la lista no abre nada ni consulta la base", async () => {
    await activarNavegador();

    for (const rol of ["admin", "SUPERADMIN", "", "ADMIN ", null]) {
      expect(await destinoDe(ingresarComoDemo(pedido(rol)))).toBe("/ingresar");
    }

    expect(dobles.findFirst).not.toHaveBeenCalled();
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });
});

describe("sin haber abierto el enlace secreto", () => {
  it("sin cookie no abre sesión", async () => {
    expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe("/ingresar");
    expect(dobles.findFirst).not.toHaveBeenCalled();
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });

  it("con una cookie escrita a mano tampoco", async () => {
    for (const valor of ["1", "true", "si", LLAVE, "a.b.c"]) {
      dobles.cookies.set(COOKIE_DEMO, valor);
      expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe(
        "/ingresar",
      );
    }
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });

  it("un token de sesión puesto en la cookie de demostración tampoco", async () => {
    dobles.cookies.set(COOKIE_DEMO, await emitirToken(CUENTA, "ADMIN"));

    expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe("/ingresar");
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });

  it("una activación dada con una llave anterior ya no sirve", async () => {
    // El enlace se filtró y se cambió `DEMO_LLAVE`.
    await activarNavegador(OTRA_LLAVE);

    expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe("/ingresar");
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });
});

describe("demostración pública (DEMO_PUBLICA)", () => {
  it("con DEMO_PUBLICA=si entra sin haber abierto el enlace", async () => {
    process.env.DEMO_PUBLICA = "si";

    expect(await destinoDe(ingresarComoDemo(pedido("COMERCIANTE")))).toBe(
      "/negocios/panel",
    );
    expect(dobles.abrirSesion).toHaveBeenCalledExactlyOnceWith(
      CUENTA,
      "COMERCIANTE",
    );
  });

  it("cualquier otro valor deja el enlace secreto como barrera", async () => {
    for (const valor of ["", "no", "true", "1", "sí"]) {
      process.env.DEMO_PUBLICA = valor;
      expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe(
        "/ingresar",
      );
    }
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });

  it("no revive una demostración vencida", async () => {
    process.env.DEMO_PUBLICA = "si";
    process.env.DEMO_VENCE = enHoras(-1);

    expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe("/ingresar");
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });
});

describe("con la demostración apagada, aunque el navegador tenga la cookie", () => {
  it.each([
    ["sin las variables", () => {
      delete process.env.DEMO_LLAVE;
      delete process.env.DEMO_VENCE;
    }],
    ["con una sola", () => {
      delete process.env.DEMO_VENCE;
    }],
    ["vencida", () => {
      process.env.DEMO_VENCE = enHoras(-1);
    }],
    ["con la fecha a más de 31 días", () => {
      process.env.DEMO_VENCE = enHoras(32 * 24);
    }],
    ["con una llave corta", () => {
      process.env.DEMO_LLAVE = "true";
    }],
  ])("%s, la acción se niega", async (_caso, apagar) => {
    await activarNavegador();
    apagar();

    expect(await destinoDe(ingresarComoDemo(pedido("ADMIN")))).toBe("/ingresar");
    expect(dobles.findFirst).not.toHaveBeenCalled();
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
  });
});

describe("el tope de ritmo", () => {
  it("pasados los 60 ingresos en diez minutos, se niega aunque todo lo demás esté bien", async () => {
    await activarNavegador();

    for (let i = 0; i < 60; i++) {
      await destinoDe(ingresarComoDemo(pedido("VECINO")));
    }
    expect(dobles.abrirSesion).toHaveBeenCalledTimes(60);

    expect(await destinoDe(ingresarComoDemo(pedido("VECINO")))).toBe(
      "/ingresar?demo=espera",
    );
    expect(dobles.abrirSesion).toHaveBeenCalledTimes(60);
  });
});

describe("quitar de este navegador", () => {
  it("borra la cookie con los mismos atributos con que se escribió", async () => {
    expect(await destinoDe(quitarDemoDeEsteNavegador())).toBe("/ingresar");

    expect(dobles.escritas).toEqual([
      {
        name: COOKIE_DEMO,
        value: "",
        maxAge: 0,
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        path: "/",
      },
    ]);
  });
});
