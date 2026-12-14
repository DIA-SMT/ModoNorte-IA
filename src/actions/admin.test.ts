import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Lo que el administrador de demostración NO puede hacer.
 *
 * Aprobar, rechazar, suspender y pausar sí puede: es lo que hay que poder
 * probar. Crear cuentas y restablecer claves no, porque son las dos cosas del
 * panel que sobreviven a la demostración o dañan a un tercero (ver
 * `puedeGestionarCuentas` en src/lib/admin-reglas.ts). Se prueba la acción y
 * no sólo la regla: lo que protege es que la acción se niegue **antes** de
 * escribir, la llame quien la llame.
 *
 * No hay base: la sesión y las escrituras son dobles.
 */

const dobles = vi.hoisted(() => ({
  requerirAdmin: vi.fn(),
  crearCuentaInvitada: vi.fn(),
  restablecerClaveDeCuenta: vi.fn(),
  cambiarPausaMunicipal: vi.fn(),
  decidirSobreComercio: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ requerirAdmin: dobles.requerirAdmin }));
vi.mock("@/lib/admin-datos", () => ({
  crearCuentaInvitada: dobles.crearCuentaInvitada,
  restablecerClaveDeCuenta: dobles.restablecerClaveDeCuenta,
  cambiarPausaMunicipal: dobles.cambiarPausaMunicipal,
  decidirSobreComercio: dobles.decidirSobreComercio,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  aprobarComercio,
  crearCuentaDeComerciante,
  levantarPausaDesdeAdmin,
  pausarCuponDesdeAdmin,
  reabrirComercio,
  rechazarComercio,
  restablecerClaveDeCuentaInvitada,
  suspenderComercio,
} from "@/actions/admin";
import {
  MOTIVO_NO_EN_DEMO,
  MOTIVO_SOLO_EJEMPLOS,
  puedeGestionarCuentas,
} from "@/lib/admin-reglas";

const ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CUENTA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function sesion(esDemo: boolean) {
  return {
    id: ADMIN,
    email: esDemo ? "demo-admin@demo.invalid" : "alguien@smt.gob.ar",
    nombre: esDemo ? "Administración de demostración" : "Alguien",
    rol: "ADMIN" as const,
    tieneClave: !esDemo,
    claveTemporal: false,
    esDemo,
  };
}

function formulario(campos: Record<string, string>): FormData {
  const datos = new FormData();
  for (const [nombre, valor] of Object.entries(campos)) {
    datos.set(nombre, valor);
  }
  return datos;
}

const CUENTA_NUEVA = {
  nombre: "Local Doce",
  email: "local12@ejemplo.com",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("puedeGestionarCuentas", () => {
  it("un administrador común puede", () => {
    expect(puedeGestionarCuentas({ esDemo: false })).toEqual({ ok: true });
  });

  it("el de demostración no, y el motivo lo dice", () => {
    expect(puedeGestionarCuentas({ esDemo: true })).toEqual({
      ok: false,
      motivo: MOTIVO_NO_EN_DEMO,
    });
    expect(MOTIVO_NO_EN_DEMO).toContain("No disponible en la demostración");
  });
});

describe("el administrador de demostración", () => {
  beforeEach(() => {
    dobles.requerirAdmin.mockResolvedValue(sesion(true));
  });

  it("no crea cuentas de comerciante", async () => {
    const estado = await crearCuentaDeComerciante(
      {},
      formulario(CUENTA_NUEVA),
    );

    expect(estado.ok).toBe(false);
    expect(estado.mensaje).toContain("No disponible en la demostración");
    // Ni clave generada ni escritura.
    expect(estado).not.toHaveProperty("generada");
    expect(dobles.crearCuentaInvitada).not.toHaveBeenCalled();
  });

  it("se niega antes de mirar el formulario: ni con datos inválidos dice otra cosa", async () => {
    const estado = await crearCuentaDeComerciante({}, formulario({}));

    expect(estado.mensaje).toContain("No disponible en la demostración");
    expect(estado.errores).toBeUndefined();
  });

  it("no restablece claves", async () => {
    const estado = await restablecerClaveDeCuentaInvitada(
      {},
      formulario({ id: CUENTA }),
    );

    expect(estado.ok).toBe(false);
    expect(estado.mensaje).toContain("No disponible en la demostración");
    expect(estado).not.toHaveProperty("generada");
    expect(dobles.restablecerClaveDeCuenta).not.toHaveBeenCalled();
  });
});

/**
 * Las seis decisiones le dicen a la escritura quién las pide, y muestran tal
 * cual lo que ella responde. Que la escritura se niegue mirando la base está
 * probado en `src/lib/admin-datos.test.ts`; acá, que la acción no se
 * «olvide» de avisarle que es el de demostración.
 */
describe("las decisiones sobre comercios y cupones", () => {
  const MOTIVO = "Un motivo cualquiera, bien largo.";
  const negado = {
    ok: false,
    motivo: "no-permitido",
    texto: MOTIVO_SOLO_EJEMPLOS,
  };

  it.each([
    ["aprobar", aprobarComercio],
    ["rechazar", rechazarComercio],
    ["suspender", suspenderComercio],
    ["reabrir", reabrirComercio],
  ] as const)("%s: pasa si es de demostración y muestra la negativa", async (_n, accion) => {
    dobles.requerirAdmin.mockResolvedValue(sesion(true));
    dobles.decidirSobreComercio.mockResolvedValue(negado);

    const estado = await accion({}, formulario({ id: CUENTA, motivo: MOTIVO }));

    expect(dobles.decidirSobreComercio.mock.calls[0]?.[0]).toMatchObject({
      adminEsDemo: true,
      comercioId: CUENTA,
    });
    expect(estado).toEqual({ ok: false, mensaje: MOTIVO_SOLO_EJEMPLOS });
  });

  it.each([
    ["pausar", pausarCuponDesdeAdmin],
    ["reanudar", levantarPausaDesdeAdmin],
  ] as const)("%s: ídem", async (_n, accion) => {
    dobles.requerirAdmin.mockResolvedValue(sesion(true));
    dobles.cambiarPausaMunicipal.mockResolvedValue(negado);

    const estado = await accion({}, formulario({ id: CUENTA, motivo: MOTIVO }));

    expect(dobles.cambiarPausaMunicipal.mock.calls[0]?.[0]).toMatchObject({
      adminEsDemo: true,
    });
    expect(estado).toEqual({ ok: false, mensaje: MOTIVO_SOLO_EJEMPLOS });
  });

  it("de un administrador común viaja `adminEsDemo: false`", async () => {
    dobles.requerirAdmin.mockResolvedValue(sesion(false));
    dobles.decidirSobreComercio.mockResolvedValue(negado);
    dobles.cambiarPausaMunicipal.mockResolvedValue(negado);

    await aprobarComercio({}, formulario({ id: CUENTA }));
    await pausarCuponDesdeAdmin({}, formulario({ id: CUENTA, motivo: MOTIVO }));

    expect(dobles.decidirSobreComercio.mock.calls[0]?.[0].adminEsDemo).toBe(false);
    expect(dobles.cambiarPausaMunicipal.mock.calls[0]?.[0].adminEsDemo).toBe(false);
  });
});

describe("un administrador común", () => {
  beforeEach(() => {
    dobles.requerirAdmin.mockResolvedValue(sesion(false));
  });

  it("sigue creando cuentas", async () => {
    dobles.crearCuentaInvitada.mockResolvedValue({
      ok: true,
      cuenta: { id: CUENTA, ...CUENTA_NUEVA },
    });

    const estado = await crearCuentaDeComerciante(
      {},
      formulario(CUENTA_NUEVA),
    );

    expect(estado.ok).toBe(true);
    expect(dobles.crearCuentaInvitada).toHaveBeenCalledOnce();
    expect(dobles.crearCuentaInvitada.mock.calls[0]?.[0]).toMatchObject({
      adminId: ADMIN,
      email: CUENTA_NUEVA.email,
    });
  });

  it("sigue restableciendo claves", async () => {
    dobles.restablecerClaveDeCuenta.mockResolvedValue({
      ok: true,
      cuenta: { id: CUENTA, ...CUENTA_NUEVA },
    });

    const estado = await restablecerClaveDeCuentaInvitada(
      {},
      formulario({ id: CUENTA }),
    );

    expect(estado.ok).toBe(true);
    expect(dobles.restablecerClaveDeCuenta).toHaveBeenCalledOnce();
  });
});
