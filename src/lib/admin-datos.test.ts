import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * El administrador de demostración contra la capa de datos del panel.
 *
 * Las reglas puras están probadas en `admin-reglas.test.ts`. Acá se prueba lo
 * que de verdad protege: que la **escritura** se niegue mirando lo que dice la
 * base del comercio —el formulario sólo manda un id—, que la condición vaya
 * también en el `WHERE`, y que las **lecturas** no dejen salir de este archivo
 * los datos personales de lo que no es de ejemplo.
 *
 * No hay base: el cliente de Prisma es un doble y se mira qué se le pidió.
 */

const dobles = vi.hoisted(() => {
  const tx = {
    comercio: { updateMany: vi.fn() },
    cupon: { updateMany: vi.fn() },
    registroDeAdmin: { create: vi.fn() },
  };
  return {
    tx,
    comercioFindUnique: vi.fn(),
    comercioFindMany: vi.fn(),
    comercioCount: vi.fn(),
    cuponFindUnique: vi.fn(),
    cuponCount: vi.fn(),
    canjeFindMany: vi.fn(),
    canjeFindFirst: vi.fn(),
    canjeCount: vi.fn(),
    usuarioFindMany: vi.fn(),
    usuarioCount: vi.fn(),
    registroFindMany: vi.fn(),
    registroCount: vi.fn(),
    transaction: vi.fn(),
  };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    comercio: {
      findUnique: dobles.comercioFindUnique,
      findMany: dobles.comercioFindMany,
      count: dobles.comercioCount,
      fields: {},
    },
    cupon: {
      findUnique: dobles.cuponFindUnique,
      count: dobles.cuponCount,
      fields: { cupoTotal: "cupoTotal" },
    },
    canje: {
      findMany: dobles.canjeFindMany,
      findFirst: dobles.canjeFindFirst,
      count: dobles.canjeCount,
    },
    usuario: { findMany: dobles.usuarioFindMany, count: dobles.usuarioCount },
    registroDeAdmin: {
      findMany: dobles.registroFindMany,
      count: dobles.registroCount,
    },
    $transaction: dobles.transaction,
  },
}));

vi.mock("@/lib/session", () => ({ requerirAdmin: vi.fn() }));
vi.mock("@/lib/auth/sesion", () => ({ instanteDeInvalidacion: () => new Date() }));
vi.mock("@/lib/cidituc-vecino", () => ({ cuentaPorDocumento: vi.fn() }));

import {
  cambiarPausaMunicipal,
  decidirSobreComercio,
  listarActividad,
  listarCanjesParaAdmin,
  listarComerciosParaAdmin,
  listarCuentasInvitadas,
  obtenerComercioParaAdmin,
  senalesDeAuditoria,
} from "@/lib/admin-datos";
import { MOTIVO_SOLO_EJEMPLOS, OCULTO_EN_DEMO } from "@/lib/admin-reglas";

const ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const COMERCIO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CUPON = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const AHORA = new Date("2026-12-14T12:00:00-03:00");
const VISTA = new Date("2026-12-14T11:30:00-03:00");
const DEMO = { esDemo: true };
const REAL = { esDemo: false };

const MARIA = { nombre: "María Laura Pérez", email: "maria@gmail.com" };
const DE_PRUEBA = { nombre: "Vecino de prueba", email: "vecino@ejemplo.invalid" };

beforeEach(() => {
  vi.resetAllMocks();
  dobles.transaction.mockImplementation(
    async (cuerpo: (tx: typeof dobles.tx) => Promise<unknown>) => cuerpo(dobles.tx),
  );
  dobles.tx.comercio.updateMany.mockResolvedValue({ count: 1 });
  dobles.tx.cupon.updateMany.mockResolvedValue({ count: 1 });
  for (const contar of [
    dobles.comercioCount,
    dobles.cuponCount,
    dobles.canjeCount,
    dobles.usuarioCount,
    dobles.registroCount,
  ]) {
    contar.mockResolvedValue(0);
  }
});

describe("decidirSobreComercio", () => {
  function comercio(esEjemplo: boolean, estado = "PENDIENTE") {
    dobles.comercioFindUnique.mockResolvedValue({
      id: COMERCIO,
      slug: "local-40",
      nombre: "Local 40",
      estado,
      esEjemplo,
    });
  }

  const pedido = (adminEsDemo: boolean, decision = "aprobar" as const) => ({
    comercioId: COMERCIO,
    decision,
    version: VISTA,
    motivo: null,
    adminId: ADMIN,
    adminEsDemo,
    ahora: AHORA,
  });

  it("aprueba sólo la ficha que se miró: la versión va en el WHERE", async () => {
    comercio(false);
    await decidirSobreComercio(pedido(false));
    expect(dobles.tx.comercio.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ actualizadoEn: VISTA }),
      }),
    );
  });

  it("si el comerciante la cambió mientras tanto, no aprueba ni deja registro", async () => {
    comercio(false);
    dobles.tx.comercio.updateMany.mockResolvedValue({ count: 0 });
    expect(await decidirSobreComercio(pedido(false))).toEqual({ ok: false, motivo: "cambio" });
    expect(dobles.tx.registroDeAdmin.create).not.toHaveBeenCalled();
  });

  it("sin versión no aprueba", async () => {
    comercio(false);
    expect(await decidirSobreComercio({ ...pedido(false), version: null })).toEqual({ ok: false, motivo: "cambio" });
    expect(dobles.transaction).not.toHaveBeenCalled();
  });

  it.each(["aprobar", "rechazar", "suspender", "reabrir"] as const)(
    "el de demostración no puede %s un comercio que no es de ejemplo, y no se escribe nada",
    async (decision) => {
      // En el estado desde el que esa decisión sí se podría tomar.
      const desde = { aprobar: "PENDIENTE", rechazar: "PENDIENTE", suspender: "APROBADO", reabrir: "RECHAZADO" }[decision];
      comercio(false, desde);

      const resultado = await decidirSobreComercio({
        ...pedido(true),
        decision,
        motivo: "Un motivo cualquiera, bien largo.",
      });

      expect(resultado).toEqual({
        ok: false,
        motivo: "no-permitido",
        texto: MOTIVO_SOLO_EJEMPLOS,
      });
      expect(dobles.transaction).not.toHaveBeenCalled();
      expect(dobles.tx.comercio.updateMany).not.toHaveBeenCalled();
      expect(dobles.tx.registroDeAdmin.create).not.toHaveBeenCalled();
    },
  );

  it("lo decide lo que dice la base del comercio: se lee `esEjemplo`", async () => {
    comercio(false);
    await decidirSobreComercio(pedido(true));

    expect(dobles.comercioFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: COMERCIO },
        select: expect.objectContaining({ esEjemplo: true }),
      }),
    );
  });

  it("sobre uno de ejemplo sí, y la condición va también en el WHERE", async () => {
    comercio(true);

    const resultado = await decidirSobreComercio(pedido(true));

    expect(resultado.ok).toBe(true);
    expect(dobles.tx.comercio.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: COMERCIO, estado: "PENDIENTE", actualizadoEn: VISTA, esEjemplo: true },
      }),
    );
    expect(dobles.tx.registroDeAdmin.create).toHaveBeenCalledOnce();
  });

  it("si entre la lectura y la escritura dejó de ser de ejemplo, no se aplica", async () => {
    comercio(true);
    dobles.tx.comercio.updateMany.mockResolvedValue({ count: 0 });

    expect(await decidirSobreComercio(pedido(true))).toEqual({
      ok: false,
      motivo: "cambio",
    });
    expect(dobles.tx.registroDeAdmin.create).not.toHaveBeenCalled();
  });

  it("a un administrador de verdad no le cambia nada", async () => {
    comercio(false);

    const resultado = await decidirSobreComercio(pedido(false));

    expect(resultado.ok).toBe(true);
    expect(dobles.tx.comercio.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: COMERCIO, estado: "PENDIENTE", actualizadoEn: VISTA },
      }),
    );
  });
});

describe("cambiarPausaMunicipal", () => {
  function cupon(esEjemplo: boolean, pausado = false) {
    dobles.cuponFindUnique.mockResolvedValue({
      id: CUPON,
      titulo: "2×1",
      estado: pausado ? "PAUSADO" : "PUBLICADO",
      pausadoPorAdmin: pausado,
      comercioId: COMERCIO,
      comercio: { slug: "local-40", esEjemplo },
    });
  }

  const pedido = (adminEsDemo: boolean, pausar: boolean) => ({
    cuponId: CUPON,
    pausar,
    motivo: pausar ? "Un motivo cualquiera, bien largo." : null,
    adminId: ADMIN,
    adminEsDemo,
    ahora: AHORA,
  });

  it.each([
    ["pausar", true],
    ["reanudar", false],
  ] as const)(
    "el de demostración no puede %s el cupón de un comercio que no es de ejemplo",
    async (_nombre, pausar) => {
      cupon(false, !pausar);

      expect(await cambiarPausaMunicipal(pedido(true, pausar))).toEqual({
        ok: false,
        motivo: "no-permitido",
        texto: MOTIVO_SOLO_EJEMPLOS,
      });
      expect(dobles.transaction).not.toHaveBeenCalled();
      expect(dobles.tx.cupon.updateMany).not.toHaveBeenCalled();
    },
  );

  it("mira el comercio del cupón en la base, no el cupón", async () => {
    cupon(false);
    await cambiarPausaMunicipal(pedido(true, true));

    expect(dobles.cuponFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          comercio: { select: { slug: true, esEjemplo: true } },
        }),
      }),
    );
  });

  it("el de un comercio de ejemplo sí, con la condición en el WHERE", async () => {
    cupon(true);

    expect((await cambiarPausaMunicipal(pedido(true, true))).ok).toBe(true);
    expect(dobles.tx.cupon.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: CUPON,
          comercio: { esEjemplo: true },
        }),
      }),
    );
  });

  it("a un administrador de verdad no le cambia nada", async () => {
    cupon(false);

    expect((await cambiarPausaMunicipal(pedido(false, true))).ok).toBe(true);
    const llamada = dobles.tx.cupon.updateMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
    };
    expect(llamada.where).not.toHaveProperty("comercio");
  });
});

describe("lo que lee el administrador de demostración", () => {
  const fichaReal = {
    id: COMERCIO,
    nombre: "Local 40 · Mercería",
    estado: "PENDIENTE",
    esEjemplo: false,
    responsable: MARIA.nombre,
    cuit: "27123456780",
    usuario: { ...MARIA, documento: "27123456780", rol: "COMERCIANTE" },
    cupones: [],
    registrosDeAdmin: [],
  };

  it("la ficha de un comercio real sale sin responsable, CUIT ni cuenta", async () => {
    dobles.comercioFindUnique.mockResolvedValue(fichaReal);

    const vista = await obtenerComercioParaAdmin(COMERCIO, AHORA, DEMO);
    const viaja = JSON.stringify(vista);

    expect(vista?.datosOcultos).toBe(true);
    expect(vista?.responsable).toBe(OCULTO_EN_DEMO);
    for (const dato of ["María", "27123456780", "maria@gmail.com"]) {
      expect(viaja).not.toContain(dato);
    }
  });

  it("la de uno de ejemplo, y cualquiera para un administrador de verdad, entera", async () => {
    dobles.comercioFindUnique.mockResolvedValue({ ...fichaReal, esEjemplo: true });
    expect(
      (await obtenerComercioParaAdmin(COMERCIO, AHORA, DEMO))?.responsable,
    ).toBe(MARIA.nombre);

    dobles.comercioFindUnique.mockResolvedValue(fichaReal);
    const vista = await obtenerComercioParaAdmin(COMERCIO, AHORA, REAL);
    expect(vista?.datosOcultos).toBe(false);
    expect(vista?.cuit).toBe("27123456780");
    expect(vista?.usuario.email).toBe(MARIA.email);
  });

  it("el listado de comercios oculta el responsable de los reales y no busca por datos restringidos", async () => {
    dobles.comercioFindMany.mockResolvedValue([
      { id: "1", nombre: "Real", esEjemplo: false, responsable: MARIA.nombre },
      { id: "2", nombre: "Ejemplo", esEjemplo: true, responsable: "Dato de ejemplo" },
    ]);

    const { comercios } = await listarComerciosParaAdmin({
      q: "maria",
      quienMira: DEMO,
    });

    expect(comercios.map((c) => c.responsable)).toEqual([
      OCULTO_EN_DEMO,
      "Dato de ejemplo",
    ]);
    const donde = JSON.stringify(dobles.comercioFindMany.mock.calls[0]?.[0].where);
    for (const campo of ["responsable", "cuit", "usuario"]) {
      expect(donde).not.toContain(campo);
    }

    // Un administrador de verdad sigue buscando por todo.
    await listarComerciosParaAdmin({ q: "maria", quienMira: REAL });
    expect(
      JSON.stringify(dobles.comercioFindMany.mock.calls[1]?.[0].where),
    ).toContain("cuit");
  });

  it("en los canjes, el nombre de un vecino real no sale; el de una cuenta de prueba sí; el correo, nunca", async () => {
    const canje = (usuario: typeof MARIA) => ({
      id: "x",
      estado: "CANJEADO",
      usuario,
      // Aunque el local sea de ejemplo: el vecino no lo es.
      cupon: { titulo: "2×1", comercio: { id: COMERCIO, nombre: "Ejemplo", esEjemplo: true } },
    });
    dobles.canjeFindMany.mockResolvedValue([canje(MARIA), canje(DE_PRUEBA)]);

    const paraDemo = await listarCanjesParaAdmin({ ahora: AHORA, quienMira: DEMO });
    expect(paraDemo.canjes.map((c) => c.usuario)).toEqual([
      { nombre: OCULTO_EN_DEMO },
      { nombre: DE_PRUEBA.nombre },
    ]);
    expect(JSON.stringify(paraDemo)).not.toContain("María");
    expect(JSON.stringify(paraDemo)).not.toContain("@");

    dobles.canjeFindMany.mockResolvedValue([canje(MARIA)]);
    const paraReal = await listarCanjesParaAdmin({ ahora: AHORA, quienMira: REAL });
    expect(paraReal.canjes[0]?.usuario).toEqual({ nombre: MARIA.nombre });
  });

  it("en las señales de auditoría tampoco", async () => {
    const filas = Array.from({ length: 6 }, (_, i) => ({
      usuarioId: "u1",
      estado: "CANJEADO",
      canjeadoEn: new Date(AHORA.getTime() - i * 3600_000),
      usuario: MARIA,
      cupon: { comercio: { id: COMERCIO, nombre: "Ejemplo" } },
    }));
    dobles.canjeFindMany.mockResolvedValue(filas);

    const senales = await senalesDeAuditoria(AHORA, DEMO);
    expect(JSON.stringify(senales)).not.toContain("María");
    for (const par of senales.pares) expect(par.vecino).toBe(OCULTO_EN_DEMO);
  });

  it("las cuentas reales ni se listan ni se pueden buscar: va en el WHERE", async () => {
    dobles.usuarioFindMany.mockResolvedValue([]);
    dobles.usuarioCount.mockResolvedValue(3);

    const sinBuscar = await listarCuentasInvitadas({ quienMira: DEMO });
    expect(sinBuscar.ocultas).toBe(3);
    expect(
      JSON.stringify(dobles.usuarioFindMany.mock.calls[0]?.[0].where),
    ).toContain('"endsWith":".invalid"');

    // Buscando no se informa cuántas hay ocultas: diría si un correo existe.
    const buscando = await listarCuentasInvitadas({
      q: "maria@gmail.com",
      quienMira: DEMO,
    });
    expect(buscando.ocultas).toBe(0);
    expect(
      JSON.stringify(dobles.usuarioFindMany.mock.calls[1]?.[0].where),
    ).toContain('"endsWith":".invalid"');

    // Un administrador de verdad las ve todas.
    const real = await listarCuentasInvitadas({ quienMira: REAL });
    expect(real.ocultas).toBe(0);
    expect(
      JSON.stringify(dobles.usuarioFindMany.mock.calls[2]?.[0].where),
    ).not.toContain("endsWith");
  });

  it("en Actividad, la cuenta de un comerciante real va sin nombre ni correo", async () => {
    dobles.registroFindMany.mockResolvedValue([
      { id: "1", accion: "CREAR_CUENTA", usuario: MARIA },
      { id: "2", accion: "CREAR_CUENTA", usuario: DE_PRUEBA },
      { id: "3", accion: "APROBAR_COMERCIO", usuario: null },
    ]);

    const { registros } = await listarActividad(1, DEMO);
    expect(registros.map((r) => r.usuario)).toEqual([
      { id: "", nombre: OCULTO_EN_DEMO, email: "" },
      DE_PRUEBA,
      null,
    ]);

    const paraReal = await listarActividad(1, REAL);
    expect(paraReal.registros[0]?.usuario).toEqual(MARIA);
  });
});
