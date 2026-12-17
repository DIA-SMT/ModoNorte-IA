import { describe, expect, it } from "vitest";

import {
  HUELLA_INICIAL,
  huellaDeRenglon,
  textoDeVerificacion,
  verificarLibreta,
  type RenglonGuardado,
  type RenglonParaHuella,
} from "@/lib/tucus-huella";

const CLAVE = "clave-de-prueba-de-al-menos-32-caracteres";
const USUARIO = "6f1c1f8e-1d3b-4a8e-9c4e-2b7a0d5e9f10";
const AHORA = new Date("2026-12-14T15:00:00.000Z");

/** Arma una libreta bien encadenada a partir de los renglones sin huella. */
function encadenar(renglones: RenglonParaHuella[]): RenglonGuardado[] {
  let anterior = HUELLA_INICIAL;
  return renglones.map((renglon) => {
    const huella = huellaDeRenglon(renglon, anterior, CLAVE);
    anterior = huella;
    return { ...renglon, huella };
  });
}

function renglon(numero: number, cantidad: number, cambios: Partial<RenglonParaHuella> = {}) {
  return {
    usuarioId: USUARIO,
    numero,
    cantidad,
    motivo: numero === 1 ? "BIENVENIDA" : "VISITA",
    visitaId: numero === 1 ? null : `visita-${numero}`,
    comercioId: null,
    compraId: null,
    saldoEnLocal: null,
    creadoEn: new Date(AHORA.getTime() + numero * 1000),
    disponibleDesde: AHORA,
    ...cambios,
  } satisfies RenglonParaHuella as RenglonParaHuella;
}

const LIBRETA = encadenar([renglon(1, 100), renglon(2, 10), renglon(3, 10)]);

describe("la cadena de huellas de la libreta", () => {
  it("una libreta escrita por la aplicación verifica", () => {
    expect(verificarLibreta(LIBRETA, 120, CLAVE)).toEqual({ ok: true, renglones: 3, suma: 120 });
  });

  it("una libreta vacía con saldo cero verifica", () => {
    expect(verificarLibreta([], 0, CLAVE).ok).toBe(true);
  });

  it("la huella cambia con cualquier dato del renglón", () => {
    const base = huellaDeRenglon(renglon(2, 10), "x", CLAVE);
    expect(huellaDeRenglon(renglon(2, 11), "x", CLAVE)).not.toBe(base);
    expect(huellaDeRenglon(renglon(2, 10, { motivo: "BIENVENIDA" }), "x", CLAVE)).not.toBe(base);
    expect(huellaDeRenglon(renglon(2, 10, { visitaId: "otra" }), "x", CLAVE)).not.toBe(base);
    expect(huellaDeRenglon(renglon(2, 10), "y", CLAVE)).not.toBe(base);
    expect(huellaDeRenglon(renglon(2, 10), "x", `${CLAVE}!`)).not.toBe(base);
  });

  it("detecta un renglón al que le cambiaron la cantidad", () => {
    const tocada = LIBRETA.map((r) => (r.numero === 2 ? { ...r, cantidad: 1000 } : r));
    expect(verificarLibreta(tocada, 1110, CLAVE)).toMatchObject({
      ok: false,
      problema: "huella",
      numero: 2,
    });
  });

  it("detecta un renglón borrado del medio", () => {
    const sinElSegundo = [LIBRETA[0]!, LIBRETA[2]!];
    expect(verificarLibreta(sinElSegundo, 110, CLAVE)).toMatchObject({
      ok: false,
      problema: "numeracion",
      numero: 2,
    });
  });

  it("detecta un renglón intercalado aunque tenga la numeración bien", () => {
    // Alguien inserta un renglón 2 «fabricado» y renumera los siguientes, pero
    // sin la clave no puede rehacer las huellas.
    const falso = { ...renglon(2, 500), huella: "0".repeat(64) };
    const intercalada = [
      LIBRETA[0]!,
      falso,
      { ...LIBRETA[1]!, numero: 3 },
      { ...LIBRETA[2]!, numero: 4 },
    ];
    expect(verificarLibreta(intercalada, 620, CLAVE)).toMatchObject({
      ok: false,
      problema: "huella",
      numero: 2,
    });
  });

  it("rehacer las huellas sin la clave verdadera no alcanza", () => {
    let anterior = HUELLA_INICIAL;
    const rehecha = [renglon(1, 100), renglon(2, 5000)].map((r) => {
      const huella = huellaDeRenglon(r, anterior, "una-clave-que-no-es-la-del-servidor");
      anterior = huella;
      return { ...r, huella };
    });
    expect(verificarLibreta(rehecha, 5100, CLAVE).ok).toBe(false);
  });

  it("detecta un saldo que no es la suma de la libreta", () => {
    expect(verificarLibreta(LIBRETA, 9999, CLAVE)).toMatchObject({
      ok: false,
      problema: "saldo",
      numero: null,
      suma: 120,
    });
  });

  it("cada resultado tiene su texto", () => {
    expect(textoDeVerificacion(verificarLibreta(LIBRETA, 120, CLAVE), 120)).toContain("íntegro");
    expect(textoDeVerificacion(verificarLibreta(LIBRETA, 1, CLAVE), 1)).toContain("saldo");
  });
});

// --------------------------------------------------------------------------
// Los renglones de cada local (formato v2)
// --------------------------------------------------------------------------

const CAFE = "11111111-1111-4111-8111-111111111111";
const LIBRERIA = "22222222-2222-4222-8222-222222222222";

/** Una compra o una visita en un local, con el saldo que queda ahí. */
function enLocal(
  numero: number,
  comercioId: string,
  cantidad: number,
  saldoEnLocal: number,
  cambios: Partial<RenglonParaHuella> = {},
): RenglonParaHuella {
  return {
    usuarioId: USUARIO,
    numero,
    cantidad,
    motivo: "COMPRA",
    visitaId: null,
    comercioId,
    compraId: `compra-${numero}`,
    saldoEnLocal,
    creadoEn: new Date(AHORA.getTime() + numero * 1000),
    disponibleDesde: AHORA,
    ...cambios,
  };
}

/** La libreta de alguien que viene de la primera versión: bienvenida y después compras. */
const MIXTA = encadenar([
  renglon(1, 100),
  enLocal(2, CAFE, 12, 12),
  enLocal(3, LIBRERIA, 6, 6),
  enLocal(4, CAFE, 10, 22, { motivo: "VISITA", compraId: null, visitaId: "visita-4" }),
]);
const SALDOS = new Map([
  [CAFE, 22],
  [LIBRERIA, 6],
]);

describe("la libreta con Tucus de cada local", () => {
  it("verifica renglones viejos y nuevos en la misma cadena", () => {
    expect(verificarLibreta(MIXTA, 128, CLAVE, SALDOS)).toEqual({
      ok: true,
      renglones: 4,
      suma: 128,
    });
  });

  it("la huella de un renglón nuevo cubre el local, la compra y el saldo del local", () => {
    const base = huellaDeRenglon(enLocal(2, CAFE, 12, 12), "x", CLAVE);
    expect(huellaDeRenglon(enLocal(2, LIBRERIA, 12, 12), "x", CLAVE)).not.toBe(base);
    expect(huellaDeRenglon(enLocal(2, CAFE, 12, 12, { compraId: "otra" }), "x", CLAVE)).not.toBe(base);
    expect(huellaDeRenglon(enLocal(2, CAFE, 12, 99), "x", CLAVE)).not.toBe(base);
  });

  it("detecta un renglón que pasaron de un local a otro", () => {
    const movida = MIXTA.map((r) => (r.numero === 3 ? { ...r, comercioId: CAFE } : r));
    expect(verificarLibreta(movida, 128, CLAVE, SALDOS)).toMatchObject({
      ok: false,
      problema: "huella",
      numero: 3,
    });
  });

  it("detecta un saldo de local tocado aunque el total cierre", () => {
    // Le pasan 5 Tucus de la librería al café en la tabla de saldos: el total
    // de la cuenta sigue dando 128.
    const tocados = new Map([
      [CAFE, 27],
      [LIBRERIA, 1],
    ]);
    expect(verificarLibreta(MIXTA, 128, CLAVE, tocados)).toMatchObject({
      ok: false,
      problema: "saldo-local",
      comercioId: CAFE,
      guardado: 27,
      suma: 22,
    });
  });

  it("detecta un saldo en un local donde la libreta no tiene nada", () => {
    const conDeMas = new Map([...SALDOS, ["33333333-3333-4333-8333-333333333333", 50]]);
    expect(verificarLibreta(MIXTA, 128, CLAVE, conDeMas)).toMatchObject({
      ok: false,
      problema: "saldo-local",
      guardado: 50,
      suma: 0,
    });
  });

  it("el problema de un local tiene su texto", () => {
    const resultado = verificarLibreta(MIXTA, 128, CLAVE, new Map([[CAFE, 1]]));
    expect(textoDeVerificacion(resultado, 128)).toContain("local");
  });
});

describe("los renglones de un canje de cupón (v3)", () => {
  const CANJE = "33333333-3333-4333-8333-333333333333";
  const CON_CANJE = encadenar([
    enLocal(1, CAFE, 150, 150),
    enLocal(2, CAFE, -120, 30, { motivo: "CANJE_DE_CUPON", compraId: null, canjeId: CANJE }),
    enLocal(3, CAFE, 120, 150, { motivo: "ANULACION_DE_CANJE", compraId: null, canjeId: CANJE }),
  ]);

  it("una libreta con un canje y su devolución verifica", () => {
    expect(verificarLibreta(CON_CANJE, 150, CLAVE, new Map([[CAFE, 150]]))).toEqual({
      ok: true,
      renglones: 3,
      suma: 150,
    });
  });

  it("los renglones de antes no cambian su huella: sin canje sigue siendo v2", () => {
    const sinCampo = enLocal(1, CAFE, 10, 10);
    const conNulo = { ...sinCampo, canjeId: null };
    expect(huellaDeRenglon(conNulo, HUELLA_INICIAL, CLAVE)).toBe(huellaDeRenglon(sinCampo, HUELLA_INICIAL, CLAVE));
  });

  it("borrarle el canje a mano a un renglón rompe su huella", () => {
    const adulterada = CON_CANJE.map((r) => (r.numero === 2 ? { ...r, canjeId: null } : r));
    const resultado = verificarLibreta(adulterada, 150, CLAVE);
    expect(resultado).toMatchObject({ ok: false, problema: "huella", numero: 2 });
  });

  it("cambiar de qué canje es también la rompe", () => {
    const adulterada = CON_CANJE.map((r) =>
      r.numero === 2 ? { ...r, canjeId: "44444444-4444-4444-8444-444444444444" } : r,
    );
    expect(verificarLibreta(adulterada, 150, CLAVE)).toMatchObject({ ok: false, problema: "huella", numero: 2 });
  });
});
