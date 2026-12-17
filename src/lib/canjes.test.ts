import type { EstadoCanje, EstadoComercio, Rol } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  ALFABETO_DEL_CODIGO_CORTO,
  DURACION_DEL_QR,
  PLAZO_DE_ANULACION,
  esCodigo,
  estadoEfectivoDelCanje,
  formatearCodigoCorto,
  generarCodigo,
  generarCodigoCorto,
  momentoDeAnulacion,
  nombreDePila,
  normalizarCodigoCorto,
  puedeAnular,
  puedeConfirmar,
  puedeEmitir,
  textoDeNoConfirmar,
  tucusQueFaltan,
  textoDeNoEmitir,
  vencimientoDelCodigo,
  CODIGO_NO_ENCONTRADO,
  type CuponParaEmitir,
  type MotivoDeNoConfirmar,
} from "@/lib/canjes";

/**
 * Estas reglas deciden quién se lleva un beneficio que paga un comerciante. Un
 * error acá no rompe una pantalla: deja canjear dos veces, canjear un cupón
 * pausado o que un local confirme el código de otro.
 */

const AHORA = new Date("2026-12-11T15:00:00.000Z");

function en(minutos: number): Date {
  return new Date(AHORA.getTime() + minutos * 60 * 1000);
}

function cupon(cambios: Partial<CuponParaEmitir> = {}): CuponParaEmitir {
  return {
    estado: "PUBLICADO",
    pausadoPorAdmin: false,
    vigenteDesde: new Date("2026-12-01T03:00:00.000Z"),
    vigenteHasta: new Date("2027-01-01T02:59:00.000Z"),
    cupoTotal: null,
    canjesRealizados: 0,
    limitePorUsuario: 1,
    ...cambios,
  };
}

function canje(estado: EstadoCanje, expiraEn = en(5), id = "c1") {
  return { id, estado, expiraEn, usuarioId: "vecino" };
}

describe("estadoEfectivoDelCanje", () => {
  it("deja EMITIDO al que todavía no venció", () => {
    expect(estadoEfectivoDelCanje(canje("EMITIDO", en(1)), AHORA)).toBe("EMITIDO");
  });

  it("da por vencido al EMITIDO cuya fecha pasó, aunque la base no lo diga", () => {
    expect(estadoEfectivoDelCanje(canje("EMITIDO", en(-1)), AHORA)).toBe("VENCIDO");
  });

  it("en el instante exacto del vencimiento ya está vencido", () => {
    expect(estadoEfectivoDelCanje(canje("EMITIDO", AHORA), AHORA)).toBe("VENCIDO");
    expect(
      estadoEfectivoDelCanje(
        canje("EMITIDO", new Date(AHORA.getTime() + 1)),
        AHORA,
      ),
    ).toBe("EMITIDO");
  });

  it("no toca los que ya salieron de EMITIDO, por vieja que sea su fecha", () => {
    for (const estado of ["CANJEADO", "ANULADO", "VENCIDO"] as const) {
      expect(estadoEfectivoDelCanje(canje(estado, en(-9999)), AHORA)).toBe(estado);
    }
  });
});

describe("vencimientoDelCodigo", () => {
  it("son diez minutos desde que se pide", () => {
    expect(DURACION_DEL_QR).toBe(600_000);
    expect(vencimientoDelCodigo(AHORA)).toEqual(en(10));
  });
});

describe("puedeEmitir", () => {
  function emitir({
    cuponDado = cupon(),
    estadoDelComercio = "APROBADO" as EstadoComercio,
    rol = "VECINO" as Rol,
    usuarioId = "vecino",
    canjes = [] as ReturnType<typeof canje>[],
  } = {}) {
    return puedeEmitir({
      cupon: cuponDado,
      comercio: { estado: estadoDelComercio, usuarioId: "duenio" },
      usuario: { id: usuarioId, rol },
      canjesDelUsuario: canjes,
      ahora: AHORA,
    });
  }

  it("deja pedir un cupón a la vista a quien nunca lo pidió", () => {
    expect(emitir()).toEqual({ ok: true, reutilizar: null });
  });

  it("un comerciante puede pedir el cupón de otro local", () => {
    expect(emitir({ rol: "COMERCIANTE", usuarioId: "otro-duenio" }).ok).toBe(true);
  });

  it("no le emite a la administración", () => {
    expect(emitir({ rol: "ADMIN" })).toEqual({ ok: false, motivo: "es-admin" });
  });

  it("no le emite al dueño del local, tenga el rol que tenga", () => {
    for (const rol of ["VECINO", "COMERCIANTE"] as const) {
      expect(emitir({ rol, usuarioId: "duenio" })).toEqual({
        ok: false,
        motivo: "local-propio",
      });
    }
  });

  it("no emite un cupón que no está a la vista, y dice por qué", () => {
    const casos: Array<[Partial<CuponParaEmitir>, string]> = [
      [{ estado: "PAUSADO" }, "pausado"],
      [{ pausadoPorAdmin: true }, "pausado"],
      [{ estado: "BORRADOR" }, "no-publicado"],
      [{ estado: "FINALIZADO" }, "no-publicado"],
      [{ vigenteHasta: en(-1) }, "vencido"],
      [{ vigenteDesde: en(1) }, "todavia-no"],
      [{ cupoTotal: 3, canjesRealizados: 3 }, "agotado"],
    ];

    for (const [cambios, estadoDelCupon] of casos) {
      expect(emitir({ cuponDado: cupon(cambios) }), estadoDelCupon).toEqual({
        ok: false,
        motivo: "no-a-la-vista",
        estadoDelCupon,
      });
    }
  });

  it("no emite el cupón de un comercio que no está aprobado", () => {
    for (const estadoDelComercio of ["PENDIENTE", "RECHAZADO"] as const) {
      expect(emitir({ estadoDelComercio })).toEqual({
        ok: false,
        motivo: "no-a-la-vista",
        estadoDelCupon: "no-publicado",
      });
    }
  });

  it("corta al llegar al límite por persona, contando sólo los CANJEADO", () => {
    expect(emitir({ canjes: [canje("CANJEADO")] })).toEqual({
      ok: false,
      motivo: "limite-alcanzado",
    });

    // Vencidos y anulados no le gastan el cupón a nadie.
    expect(
      emitir({
        canjes: [
          canje("EMITIDO", en(-30)),
          canje("VENCIDO", en(-30)),
          canje("ANULADO", en(-30)),
        ],
      }),
    ).toEqual({ ok: true, reutilizar: null });
  });

  it("respeta un límite mayor a uno", () => {
    const dos = cupon({ limitePorUsuario: 2 });
    expect(emitir({ cuponDado: dos, canjes: [canje("CANJEADO")] }).ok).toBe(true);
    expect(
      emitir({
        cuponDado: dos,
        canjes: [canje("CANJEADO"), canje("CANJEADO")],
      }),
    ).toEqual({ ok: false, motivo: "limite-alcanzado" });
  });

  it("reutiliza el código vigente en vez de sumar otro", () => {
    const vigente = canje("EMITIDO", en(4), "vigente");
    expect(
      emitir({ canjes: [canje("EMITIDO", en(-20), "viejo"), vigente] }),
    ).toEqual({ ok: true, reutilizar: vigente });
  });

  it("si hubiera dos vigentes, reutiliza el que más dura", () => {
    const corto = canje("EMITIDO", en(2), "corto");
    const largo = canje("EMITIDO", en(8), "largo");
    const veredicto = emitir({ canjes: [corto, largo] });
    expect(veredicto.ok && veredicto.reutilizar?.id).toBe("largo");
  });

  it("con el límite alcanzado no reutiliza un código que igual no se podría confirmar", () => {
    expect(
      emitir({ canjes: [canje("CANJEADO"), canje("EMITIDO", en(5))] }),
    ).toEqual({ ok: false, motivo: "limite-alcanzado" });
  });

  it("el rol y el local propio se dicen antes que el estado del cupón", () => {
    const pausado = cupon({ estado: "PAUSADO" });
    expect(emitir({ cuponDado: pausado, rol: "ADMIN" })).toMatchObject({
      motivo: "es-admin",
    });
    expect(emitir({ cuponDado: pausado, usuarioId: "duenio" })).toMatchObject({
      motivo: "local-propio",
    });
  });
});

describe("textoDeNoEmitir", () => {
  it("tiene un texto para cada motivo", () => {
    const veredictos = [
      { ok: false, motivo: "es-admin" },
      { ok: false, motivo: "local-propio" },
      { ok: false, motivo: "limite-alcanzado" },
      { ok: false, motivo: "no-a-la-vista", estadoDelCupon: "agotado" },
      { ok: false, motivo: "no-a-la-vista", estadoDelCupon: "vencido" },
      { ok: false, motivo: "no-a-la-vista", estadoDelCupon: "todavia-no" },
      { ok: false, motivo: "no-a-la-vista", estadoDelCupon: "pausado" },
      { ok: false, motivo: "no-a-la-vista", estadoDelCupon: "no-publicado" },
    ] as const;

    const titulos = veredictos.map((veredicto) => {
      const { titulo, texto } = textoDeNoEmitir(veredicto, 1);
      expect(titulo.length).toBeGreaterThan(5);
      expect(texto.length).toBeGreaterThan(5);
      return titulo;
    });
    expect(new Set(titulos).size).toBe(veredictos.length);
  });

  it("dice el límite cuando es más de uno", () => {
    expect(
      textoDeNoEmitir({ ok: false, motivo: "limite-alcanzado" }, 3).texto,
    ).toContain("3 veces");
  });
});

describe("puedeConfirmar", () => {
  function confirmar({
    canjeDado = canje("EMITIDO"),
    cuponDado = cupon(),
    estadoDelComercio = "APROBADO" as EstadoComercio,
    comercioDelQueConfirma = "local",
    usuarioQueConfirmaId = "duenio" as string | undefined,
    canjeadosDelVecino = undefined as number | undefined,
  } = {}) {
    return puedeConfirmar({
      canje: canjeDado,
      cupon: cuponDado,
      comercio: { id: "local", estado: estadoDelComercio },
      comercioDelQueConfirma: { id: comercioDelQueConfirma },
      usuarioQueConfirmaId,
      canjeadosDelVecino,
      ahora: AHORA,
    });
  }

  function motivo(veredicto: ReturnType<typeof confirmar>) {
    return veredicto.ok ? null : veredicto.motivo;
  }

  it("deja confirmar un código vigente de un cupón a la vista del propio local", () => {
    expect(confirmar()).toEqual({ ok: true });
  });

  it("un código de otro local es ajeno, esté como esté", () => {
    expect(motivo(confirmar({ comercioDelQueConfirma: "otro" }))).toBe("ajeno");
    // Ni siquiera se le cuenta que ya se usó o que venció.
    expect(
      motivo(
        confirmar({
          comercioDelQueConfirma: "otro",
          canjeDado: canje("CANJEADO"),
        }),
      ),
    ).toBe("ajeno");
    expect(
      motivo(
        confirmar({
          comercioDelQueConfirma: "otro",
          canjeDado: canje("EMITIDO", en(-1)),
        }),
      ),
    ).toBe("ajeno");
  });

  it("nadie se confirma su propio código", () => {
    expect(motivo(confirmar({ usuarioQueConfirmaId: "vecino" }))).toBe("propio");
  });

  it("un código es de un solo uso", () => {
    expect(motivo(confirmar({ canjeDado: canje("CANJEADO") }))).toBe(
      "ya-canjeado",
    );
  });

  it("no confirma un código vencido, lo diga la base o la fecha", () => {
    expect(motivo(confirmar({ canjeDado: canje("EMITIDO", en(-1)) }))).toBe(
      "vencido",
    );
    expect(motivo(confirmar({ canjeDado: canje("EMITIDO", AHORA) }))).toBe(
      "vencido",
    );
    expect(motivo(confirmar({ canjeDado: canje("VENCIDO", en(-1)) }))).toBe(
      "vencido",
    );
  });

  it("no confirma un código anulado", () => {
    expect(motivo(confirmar({ canjeDado: canje("ANULADO") }))).toBe("anulado");
  });

  it("no confirma si el comercio dejó de estar aprobado", () => {
    for (const estadoDelComercio of ["PENDIENTE", "RECHAZADO"] as const) {
      expect(motivo(confirmar({ estadoDelComercio }))).toBe(
        "comercio-no-aprobado",
      );
    }
  });

  it("mira cómo está el cupón ahora, no cuando se pidió el código", () => {
    const casos: Array<[Partial<CuponParaEmitir>, MotivoDeNoConfirmar]> = [
      [{ estado: "PAUSADO" }, "cupon-pausado"],
      [{ pausadoPorAdmin: true }, "cupon-pausado"],
      [{ estado: "FINALIZADO" }, "cupon-finalizado"],
      [{ estado: "BORRADOR" }, "cupon-finalizado"],
      [{ vigenteHasta: en(-1) }, "cupon-vencido"],
      [{ vigenteDesde: en(1) }, "cupon-todavia-no"],
      [{ cupoTotal: 1, canjesRealizados: 1 }, "cupo-agotado"],
    ];

    for (const [cambios, esperado] of casos) {
      expect(motivo(confirmar({ cuponDado: cupon(cambios) })), esperado).toBe(
        esperado,
      );
    }
  });

  it("con cupo de sobra confirma", () => {
    expect(
      confirmar({ cuponDado: cupon({ cupoTotal: 2, canjesRealizados: 1 }) }).ok,
    ).toBe(true);
  });

  it("avisa si el vecino ya llegó a su límite, cuando se le pasa la cuenta", () => {
    expect(motivo(confirmar({ canjeadosDelVecino: 1 }))).toBe("limite-alcanzado");
    expect(confirmar({ canjeadosDelVecino: 0 }).ok).toBe(true);
    expect(
      confirmar({
        cuponDado: cupon({ limitePorUsuario: 2 }),
        canjeadosDelVecino: 1,
      }).ok,
    ).toBe(true);
  });

  it("el estado del código se dice antes que el del cupón", () => {
    expect(
      motivo(
        confirmar({
          canjeDado: canje("CANJEADO"),
          cuponDado: cupon({ estado: "PAUSADO" }),
        }),
      ),
    ).toBe("ya-canjeado");
  });
});

describe("textoDeNoConfirmar", () => {
  it("un código ajeno se dice igual que uno que no existe", () => {
    expect(textoDeNoConfirmar("ajeno")).toEqual(CODIGO_NO_ENCONTRADO);
    expect(textoDeNoConfirmar("propio")).toEqual(CODIGO_NO_ENCONTRADO);
  });

  it("los demás motivos tienen cada uno su texto", () => {
    const motivos: MotivoDeNoConfirmar[] = [
      "ya-canjeado",
      "vencido",
      "anulado",
      "comercio-no-aprobado",
      "cupon-pausado",
      "cupon-finalizado",
      "cupon-todavia-no",
      "cupon-vencido",
      "cupo-agotado",
      "limite-alcanzado",
      "sin-tucus",
    ];
    const titulos = new Set(motivos.map((m) => textoDeNoConfirmar(m).titulo));
    expect(titulos.size).toBe(motivos.length);
    expect(titulos.has(CODIGO_NO_ENCONTRADO.titulo)).toBe(false);
  });
});

describe("puedeAnular", () => {
  function anular(estado: EstadoCanje, canjeadoEn: Date | null) {
    return puedeAnular({ estado, canjeadoEn }, AHORA);
  }

  it("deja anular un canje confirmado dentro de las 24 horas", () => {
    expect(anular("CANJEADO", en(-1))).toEqual({ ok: true });
    expect(
      anular("CANJEADO", new Date(AHORA.getTime() - PLAZO_DE_ANULACION + 1)),
    ).toEqual({ ok: true });
  });

  it("a las 24 horas justas ya no", () => {
    expect(
      anular("CANJEADO", new Date(AHORA.getTime() - PLAZO_DE_ANULACION)),
    ).toEqual({ ok: false, motivo: "fuera-de-plazo" });
    expect(anular("CANJEADO", en(-60 * 48))).toEqual({
      ok: false,
      motivo: "fuera-de-plazo",
    });
  });

  it("sólo se anula lo que está CANJEADO", () => {
    for (const estado of ["EMITIDO", "VENCIDO", "ANULADO"] as const) {
      expect(anular(estado, en(-1))).toEqual({
        ok: false,
        motivo: "no-canjeado",
      });
    }
    expect(anular("CANJEADO", null)).toEqual({
      ok: false,
      motivo: "no-canjeado",
    });
  });
});

describe("códigos", () => {
  it("el largo son 32 bytes en base64url: 43 caracteres seguros en una URL", () => {
    const codigo = generarCodigo();
    expect(codigo).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(codigo, "base64url")).toHaveLength(32);
    expect(encodeURIComponent(codigo)).toBe(codigo);
    expect(esCodigo(codigo)).toBe(true);
  });

  it("no repite códigos largos", () => {
    const codigos = new Set(Array.from({ length: 200 }, generarCodigo));
    expect(codigos.size).toBe(200);
  });

  it("esCodigo rechaza lo que no tiene la forma", () => {
    for (const valor of [
      "",
      "abc",
      "a".repeat(42),
      "a".repeat(44),
      `${"a".repeat(42)}=`,
      `${"a".repeat(42)}/`,
      `${"a".repeat(42)} `,
      undefined,
      null,
      42,
      ["a".repeat(43)],
    ]) {
      expect(esCodigo(valor), String(valor)).toBe(false);
    }
  });

  it("el alfabeto del corto no tiene caracteres que se confundan", () => {
    for (const ambiguo of "0O1ILSZBU") {
      expect(ALFABETO_DEL_CODIGO_CORTO, ambiguo).not.toContain(ambiguo);
    }
    expect(ALFABETO_DEL_CODIGO_CORTO).toBe(
      ALFABETO_DEL_CODIGO_CORTO.toUpperCase(),
    );
    expect(new Set(ALFABETO_DEL_CODIGO_CORTO).size).toBe(
      ALFABETO_DEL_CODIGO_CORTO.length,
    );
  });

  it("el corto son seis caracteres del alfabeto", () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const codigo = generarCodigoCorto();
      expect(codigo).toHaveLength(6);
      for (const caracter of codigo) {
        expect(ALFABETO_DEL_CODIGO_CORTO).toContain(caracter);
        vistos.add(caracter);
      }
      // Lo que se genera se tiene que poder tipear de vuelta tal cual.
      expect(normalizarCodigoCorto(codigo)).toBe(codigo);
    }
    // En 3000 caracteres tienen que haber salido todos los del alfabeto.
    expect(vistos.size).toBe(ALFABETO_DEL_CODIGO_CORTO.length);
  });

  it("se muestra partido al medio", () => {
    expect(formatearCodigoCorto("ACD234")).toBe("ACD-234");
  });

  it("normaliza lo que se tipea: guiones, espacios y minúsculas", () => {
    for (const tipeado of [
      "ACD-234",
      "acd-234",
      " acd 234 ",
      "ACD234",
      "a c d - 2 3 4",
      "ACD–234",
      "acd.234",
      "ACD\t234\n",
    ]) {
      expect(normalizarCodigoCorto(tipeado), tipeado).toBe("ACD234");
    }
  });

  it("lleva los parecidos al que está en el alfabeto", () => {
    expect(normalizarCodigoCorto("SZB-UAC")).toBe("528VAC");
    expect(normalizarCodigoCorto("szb-uac")).toBe("528VAC");
  });

  it("lo que se muestra se puede tipear de vuelta", () => {
    const codigo = generarCodigoCorto();
    expect(normalizarCodigoCorto(formatearCodigoCorto(codigo))).toBe(codigo);
  });

  it("rechaza lo que no puede ser un código", () => {
    for (const valor of [
      "",
      "ACD23",
      "ACD2345",
      "ACD-23O", // la O no está, y no se adivina si era un cero
      "ACD-230",
      "ACD-23I",
      "ACD-23L",
      "ACD-231",
      "ACD-23Ñ",
      "ACD-23%",
      "ACD23'",
      "A".repeat(200),
      undefined,
      null,
      123456,
      ["ACD234"],
    ]) {
      expect(normalizarCodigoCorto(valor), String(valor)).toBeNull();
    }
  });
});

describe("nombreDePila", () => {
  it("se queda con el primer nombre y nada más", () => {
    expect(nombreDePila("María Laura Pérez")).toBe("María");
    expect(nombreDePila("  juan   garcía ")).toBe("juan");
    expect(nombreDePila("Ana")).toBe("Ana");
  });

  it("sin nombre no inventa uno ni deja el lugar vacío", () => {
    expect(nombreDePila("")).toBe("Vecino");
    expect(nombreDePila("   ")).toBe("Vecino");
  });

  it("acota un nombre desmedido", () => {
    expect(nombreDePila("x".repeat(500))).toHaveLength(30);
  });
});

describe("momentoDeAnulacion", () => {
  const actualizadoEn = new Date("2026-12-11T15:00:00Z");

  it("es la fecha de anulación, no la de la última escritura", () => {
    const anuladoEn = new Date("2026-12-10T12:00:00Z");
    expect(momentoDeAnulacion({ anuladoEn, actualizadoEn })).toBe(anuladoEn);
  });

  it("una anulación anterior a la columna cae en `actualizadoEn`", () => {
    expect(momentoDeAnulacion({ anuladoEn: null, actualizadoEn })).toBe(
      actualizadoEn,
    );
  });
});

describe("cupones con precio en Tucus", () => {
  const comercio = { estado: "APROBADO" as EstadoComercio, usuarioId: "duenio" };
  const vecino = { id: "vecino", rol: "VECINO" as Rol };

  function emitir(precio: number | null, saldo: number) {
    return puedeEmitir({
      cupon: cupon({ tucusPorCanje: precio }),
      comercio,
      usuario: vecino,
      canjesDelUsuario: [],
      saldoEnLocal: saldo,
      ahora: AHORA,
    });
  }

  it("un regalo no mira el saldo", () => {
    expect(emitir(null, 0)).toEqual({ ok: true, reutilizar: null });
  });

  it("con el saldo justo se puede pedir", () => {
    expect(emitir(120, 120).ok).toBe(true);
  });

  it("sin saldo suficiente no se da el código, y dice cuántos faltan", () => {
    expect(emitir(120, 95)).toEqual({ ok: false, motivo: "sin-tucus", faltan: 25 });
    expect(textoDeNoEmitir({ ok: false, motivo: "sin-tucus", faltan: 25 }, 1).texto).toContain("25");
  });

  it("el saldo pesa después del límite por persona: quien ya lo usó lee eso primero", () => {
    const veredicto = puedeEmitir({
      cupon: cupon({ tucusPorCanje: 120 }),
      comercio,
      usuario: vecino,
      canjesDelUsuario: [canje("CANJEADO")],
      saldoEnLocal: 0,
      ahora: AHORA,
    });
    expect(veredicto).toEqual({ ok: false, motivo: "limite-alcanzado" });
  });

  it("el mostrador avisa antes si al vecino ya no le alcanza", () => {
    const base = {
      cupon: cupon(),
      comercio: { id: "local", estado: "APROBADO" as EstadoComercio },
      comercioDelQueConfirma: { id: "local" },
      ahora: AHORA,
    };
    const conPrecio = { ...canje("EMITIDO"), tucusPorCanje: 120 };
    expect(puedeConfirmar({ ...base, canje: conPrecio, saldoDelVecino: 119 })).toEqual({
      ok: false,
      motivo: "sin-tucus",
    });
    expect(puedeConfirmar({ ...base, canje: conPrecio, saldoDelVecino: 120 })).toEqual({ ok: true });
    // Sin saldo leído (o de regalo) decide la transacción.
    expect(puedeConfirmar({ ...base, canje: conPrecio })).toEqual({ ok: true });
    expect(puedeConfirmar({ ...base, canje: canje("EMITIDO"), saldoDelVecino: 0 })).toEqual({ ok: true });
  });

  it("tucusQueFaltan no da negativos", () => {
    expect(tucusQueFaltan(100, 250)).toBe(0);
    expect(tucusQueFaltan(null, 0)).toBe(0);
    expect(tucusQueFaltan(100, 40)).toBe(60);
  });
});
