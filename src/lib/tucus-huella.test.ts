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
    creadoEn: new Date(AHORA.getTime() + numero * 1000),
    disponibleDesde: AHORA,
    ...cambios,
  } satisfies RenglonParaHuella;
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
