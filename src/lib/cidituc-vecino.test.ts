import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * CiDiTuc frente a una cuenta creada por invitación.
 *
 * Desde que la administración crea cuentas de comerciante con correo y
 * contraseña (`/admin/cuentas`), hay cuentas con contraseña que no son de
 * administración. Estas pruebas fijan qué hace el ingreso por CiDiTuc cuando
 * se cruza con una:
 *
 *  · Coincidir en el **correo** no alcanza para entrar: ese correo lo escribió
 *    la persona en CiDiTuc y nadie nos asegura que sea suyo. Si alcanzara,
 *    anotarse allá con el correo de un comerciante sería quedarse con su local.
 *  · Con el **documento** cargado en la cuenta, sí: el documento lo verifica
 *    CiDiTuc. Es para lo que sirve el campo opcional del alta.
 *
 * No hay base: se reemplazan el cliente de Prisma y la escritura de la cookie
 * por dobles, y se mira qué consultó y qué escribió `vincularPersona`.
 */

const dobles = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  abrirSesion: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: dobles.queryRaw,
    usuario: {
      findUnique: dobles.findUnique,
      update: dobles.update,
      create: dobles.create,
    },
  },
}));

vi.mock("@/lib/auth/sesion", () => ({ abrirSesion: dobles.abrirSesion }));

import { vincularPersona } from "@/lib/cidituc-vecino";
import { CUENTAS_DE_DEMO } from "@/lib/demo-cuentas";
import { TUCUS_DE_BIENVENIDA } from "@/lib/tucus";
import { claveDeLibreta, HUELLA_INICIAL, huellaDeRenglon } from "@/lib/tucus-huella";

const INVITADA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NUEVA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CORREO = "local12@ejemplo.com";
const CUIL = "20123456786";

beforeEach(() => {
  vi.clearAllMocks();
  dobles.create.mockImplementation(
    async ({ data }: { data: { rol: string } }) => ({
      id: NUEVA,
      rol: data.rol,
    }),
  );
});

describe("cuenta invitada SIN documento", () => {
  beforeEach(() => {
    // Nadie tiene ese documento todavía.
    dobles.queryRaw.mockResolvedValue([]);
    // El correo que trae CiDiTuc es el de la cuenta invitada.
    dobles.findUnique.mockResolvedValue({
      id: INVITADA,
      rol: "COMERCIANTE",
      email: CORREO,
      documento: null,
      passwordHash: "$2b$10$un-hash-cualquiera",
    });
  });

  it("no se engancha por coincidir en el correo", async () => {
    const resultado = await vincularPersona({
      id: "77",
      documento: CUIL,
      nombre: "Alguien que escribió ese correo en CiDiTuc",
      email: CORREO,
    });

    // No se le anotó el documento a la cuenta invitada…
    expect(dobles.update).not.toHaveBeenCalled();
    // …ni se abrió una sesión sobre ella.
    expect(dobles.abrirSesion).not.toHaveBeenCalledWith(
      INVITADA,
      expect.anything(),
    );
    // La persona entra igual, pero a una cuenta propia y de vecino.
    expect(resultado).toEqual({ ok: true, rol: "VECINO" });
    expect(dobles.abrirSesion).toHaveBeenCalledExactlyOnceWith(NUEVA, "VECINO");
  });

  it("la cuenta nueva no usa ese correo ni lleva contraseña", async () => {
    await vincularPersona({
      id: "77",
      documento: CUIL,
      nombre: null,
      email: CORREO,
    });

    expect(dobles.create).toHaveBeenCalledOnce();
    const alta = dobles.create.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };

    expect(alta.data.email).toBe("cidituc-12345678@cidituc.invalid");
    expect(alta.data.documento).toBe(CUIL);
    expect(alta.data.rol).toBe("VECINO");
    expect(alta.data).not.toHaveProperty("passwordHash");
    // Tampoco nace con la marca de clave temporal: no tiene clave.
    expect(alta.data).not.toHaveProperty("claveTemporal");
    // Crear la cuenta da Tucus: la bienvenida va en la misma escritura.
    expect(alta.data.saldoTucus).toBe(TUCUS_DE_BIENVENIDA);
    expect(alta.data.bienvenidaTucusEn).toBeInstanceOf(Date);
    expect(alta.data.movimientosDeTucus).toMatchObject({
      create: { numero: 1, cantidad: TUCUS_DE_BIENVENIDA, motivo: "BIENVENIDA" },
    });
    // Y es el primer eslabón de la cadena: su huella es la de esta cuenta.
    const renglon = (alta.data.movimientosDeTucus as { create: Record<string, unknown> }).create;
    expect(renglon.huella).toBe(
      huellaDeRenglon(
        {
          usuarioId: alta.data.id as string,
          numero: 1,
          cantidad: TUCUS_DE_BIENVENIDA,
          motivo: "BIENVENIDA",
          visitaId: null,
          creadoEn: renglon.creadoEn as Date,
          disponibleDesde: renglon.disponibleDesde as Date,
        },
        HUELLA_INICIAL,
        claveDeLibreta(),
      ),
    );
  });
});

describe("cuenta invitada CON documento", () => {
  it("entra a esa misma cuenta por el documento, con su rol", async () => {
    dobles.queryRaw.mockResolvedValue([{ id: INVITADA, rol: "COMERCIANTE" }]);

    const resultado = await vincularPersona({
      id: "77",
      documento: CUIL,
      nombre: "La dueña del local",
      // Aunque en CiDiTuc tenga otro correo: la identidad es el documento.
      email: "otro-correo@ejemplo.com",
    });

    expect(resultado).toEqual({ ok: true, rol: "COMERCIANTE" });
    expect(dobles.abrirSesion).toHaveBeenCalledExactlyOnceWith(
      INVITADA,
      "COMERCIANTE",
    );
    // No se miró el correo, no se creó ni se modificó nada.
    expect(dobles.findUnique).not.toHaveBeenCalled();
    expect(dobles.create).not.toHaveBeenCalled();
    expect(dobles.update).not.toHaveBeenCalled();
  });

  it("recién invitada, todavía VECINO, también", async () => {
    dobles.queryRaw.mockResolvedValue([{ id: INVITADA, rol: "VECINO" }]);

    const resultado = await vincularPersona({
      id: "77",
      documento: "12345678",
      nombre: null,
      email: null,
    });

    expect(resultado).toEqual({ ok: true, rol: "VECINO" });
    expect(dobles.abrirSesion).toHaveBeenCalledExactlyOnceWith(
      INVITADA,
      "VECINO",
    );
  });
});

describe("lo que ya valía y no cambió", () => {
  it("una cuenta en blanco (sin clave ni documento) sí se engancha por correo", async () => {
    dobles.queryRaw.mockResolvedValue([]);
    dobles.findUnique.mockResolvedValue({
      id: INVITADA,
      rol: "COMERCIANTE",
      email: CORREO,
      documento: null,
      passwordHash: null,
    });

    const resultado = await vincularPersona({
      id: "77",
      documento: CUIL,
      nombre: null,
      email: CORREO,
    });

    expect(resultado).toEqual({ ok: true, rol: "COMERCIANTE" });
    expect(dobles.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: INVITADA },
      data: { documento: CUIL },
    });
    expect(dobles.create).not.toHaveBeenCalled();
  });

  it("una cuenta de administración no se engancha por correo, y corta", async () => {
    dobles.queryRaw.mockResolvedValue([]);
    dobles.findUnique.mockResolvedValue({
      id: INVITADA,
      rol: "ADMIN",
      email: CORREO,
      documento: null,
      passwordHash: "$2b$10$un-hash-cualquiera",
    });
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});

    const resultado = await vincularPersona({
      id: "77",
      documento: CUIL,
      nombre: null,
      email: CORREO,
    });

    expect(resultado).toEqual({ ok: false, motivo: "cuenta-administracion" });
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
    expect(dobles.create).not.toHaveBeenCalled();
    aviso.mockRestore();
  });
});

/**
 * Las cuentas de demostración (src/lib/demo-cuentas.ts) no tienen contraseña
 * ni documento: justo la forma de una cuenta «en blanco», que es la que se
 * engancha por correo. Lo que las deja afuera es que sus correos terminan en
 * `.invalid`. Si alguien pudiera quedarse con una anotándose en CiDiTuc con
 * ese correo, tendría una cuenta —la de ADMIN incluida— que no depende del
 * enlace secreto ni vence con la demostración.
 */
describe("cuentas de demostración", () => {
  const DEMO = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

  beforeEach(() => {
    // No tienen documento, así que por documento nunca se las encuentra.
    dobles.queryRaw.mockResolvedValue([]);
  });

  it.each(["VECINO", "COMERCIANTE"] as const)(
    "la de %s no se engancha por coincidir en el correo",
    async (rol) => {
      const { email } = CUENTAS_DE_DEMO[rol];
      dobles.findUnique.mockResolvedValue({
        id: DEMO,
        rol,
        email,
        documento: null,
        passwordHash: null,
      });

      const resultado = await vincularPersona({
        id: "88",
        documento: CUIL,
        nombre: "Alguien que escribió ese correo en CiDiTuc",
        email,
      });

      expect(dobles.update).not.toHaveBeenCalled();
      expect(dobles.abrirSesion).not.toHaveBeenCalledWith(
        DEMO,
        expect.anything(),
      );
      // Entra, pero a una cuenta propia, de vecino y con otro correo.
      expect(resultado).toEqual({ ok: true, rol: "VECINO" });
      expect(dobles.abrirSesion).toHaveBeenCalledExactlyOnceWith(
        NUEVA,
        "VECINO",
      );
      const alta = dobles.create.mock.calls[0]?.[0] as {
        data: Record<string, unknown>;
      };
      expect(alta.data.email).toBe("cidituc-12345678@cidituc.invalid");
    },
  );

  it("la de ADMIN corta el ingreso, como cualquier cuenta de administración", async () => {
    const { email } = CUENTAS_DE_DEMO.ADMIN;
    dobles.findUnique.mockResolvedValue({
      id: DEMO,
      rol: "ADMIN",
      email,
      documento: null,
      passwordHash: null,
    });
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});

    const resultado = await vincularPersona({
      id: "88",
      documento: CUIL,
      nombre: null,
      email,
    });

    expect(resultado).toEqual({ ok: false, motivo: "cuenta-administracion" });
    expect(dobles.abrirSesion).not.toHaveBeenCalled();
    expect(dobles.update).not.toHaveBeenCalled();
    expect(dobles.create).not.toHaveBeenCalled();
    aviso.mockRestore();
  });
});
