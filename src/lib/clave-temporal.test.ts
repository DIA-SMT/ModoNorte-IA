import { describe, expect, it } from "vitest";

import {
  ALFABETO_DE_CLAVE_TEMPORAL,
  generarClaveTemporal,
  LARGO_DE_CLAVE_TEMPORAL,
} from "@/lib/clave-temporal";
import { agruparClave, CLAVE_MINIMA } from "@/lib/claves";

describe("generarClaveTemporal", () => {
  it("tiene doce caracteres, todos del alfabeto sin ambiguos", () => {
    for (let i = 0; i < 200; i++) {
      const clave = generarClaveTemporal();
      expect(clave).toHaveLength(LARGO_DE_CLAVE_TEMPORAL);
      for (const caracter of clave) {
        expect(ALFABETO_DE_CLAVE_TEMPORAL).toContain(caracter);
      }
    }
  });

  it("no lleva los caracteres que se confunden al dictarla", () => {
    expect(ALFABETO_DE_CLAVE_TEMPORAL).not.toMatch(/[0O1ILSZBU]/);
  });

  it("no se repite", () => {
    const claves = new Set<string>();
    for (let i = 0; i < 500; i++) claves.add(generarClaveTemporal());
    expect(claves.size).toBe(500);
  });

  it("usa todo el alfabeto, sin preferir el principio", () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 300; i++) {
      for (const caracter of generarClaveTemporal()) vistos.add(caracter);
    }
    expect(vistos.size).toBe(ALFABETO_DE_CLAVE_TEMPORAL.length);
  });

  it("cumple el mínimo que se le pide a la clave que la reemplaza", () => {
    expect(LARGO_DE_CLAVE_TEMPORAL).toBeGreaterThanOrEqual(CLAVE_MINIMA);
  });
});

describe("agruparClave", () => {
  it("la parte de a cuatro, sin perder ni agregar nada", () => {
    expect(agruparClave("ACDEFGHJKMNP")).toEqual(["ACDE", "FGHJ", "KMNP"]);
    expect(agruparClave("ACDEFGHJKMNP").join("")).toBe("ACDEFGHJKMNP");
  });

  it("un resto queda en un grupo más corto", () => {
    expect(agruparClave("ACDEFG")).toEqual(["ACDE", "FG"]);
    expect(agruparClave("")).toEqual([]);
  });
});
