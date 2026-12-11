import { describe, expect, it } from "vitest";

import { formatearCuit, normalizarCuit } from "@/lib/cuit";

/**
 * Los CUIT de acá son números armados para la prueba: tienen el dígito
 * verificador bien calculado, pero no se eligieron por ser de nadie.
 */

describe("normalizarCuit", () => {
  it("acepta el CUIT con guiones o sin ellos y devuelve los once dígitos", () => {
    expect(normalizarCuit("20-12345678-6")).toBe("20123456786");
    expect(normalizarCuit("20123456786")).toBe("20123456786");
    expect(normalizarCuit("  27-11111111-7 ")).toBe("27111111117");
  });

  it("acepta el verificador cero", () => {
    // Con estos diez dígitos la cuenta da 11, que se escribe 0.
    expect(normalizarCuit("20-00000040-0")).toBe("20000000400");
  });

  it("rechaza un dígito verificador que no corresponde", () => {
    expect(normalizarCuit("20-12345678-5")).toBeNull();
    expect(normalizarCuit("20123456780")).toBeNull();
  });

  it("rechaza un dígito cambiado en el medio", () => {
    expect(normalizarCuit("20-12345679-6")).toBeNull();
  });

  it("rechaza las combinaciones que no tienen verificador posible", () => {
    // Con estos diez dígitos la cuenta da 10: no hay CUIT que empiece así.
    expect(normalizarCuit("20-00000001-0")).toBeNull();
    expect(normalizarCuit("20-00000001-1")).toBeNull();
  });

  it("rechaza lo que no tiene la forma", () => {
    for (const valor of [
      "",
      "2012345678",
      "201234567866",
      "20 12345678 6",
      "2-012345678-6",
      "20-12345678-6x",
      "veinte",
    ]) {
      expect(normalizarCuit(valor), valor).toBeNull();
    }
  });
});

describe("formatearCuit", () => {
  it("le pone los guiones", () => {
    expect(formatearCuit("20123456786")).toBe("20-12345678-6");
  });

  it("deja como está lo que no son once dígitos", () => {
    expect(formatearCuit("123")).toBe("123");
  });
});
