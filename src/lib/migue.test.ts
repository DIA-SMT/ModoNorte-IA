import { describe, expect, it } from "vitest";

import { leerRespuestaDeMigue, mensajeParaMigue, tucusPorElValor } from "@/lib/migue";

const REGLA = { centavosPorTucu: 100_000, tucusPorVisita: 5 }; // 1 Tucu cada $1.000
const LOCAL = { clientesConTucus: 12, saldoMediano: 40, comprasDelMes: 30, tucusPorCompraPromedio: 8 };
const PEDIDO = {
  titulo: "Café con medialuna",
  detalle: "Un café chico y una medialuna",
  sello: "Gratis",
  condiciones: null,
  valorCentavos: 450_000,
};

describe("Migue", () => {
  it("la cuenta de referencia: lo que junta gastando lo que vale el beneficio", () => {
    expect(tucusPorElValor(450_000, REGLA)).toBe(5);
    expect(tucusPorElValor(10_000, REGLA)).toBe(1); // nunca cero
    expect(tucusPorElValor(null, REGLA)).toBeNull();
  });

  it("el mensaje lleva el cupón entre etiquetas y los números del local", () => {
    const texto = mensajeParaMigue(PEDIDO, REGLA, LOCAL);
    expect(texto).toContain("<cupon>");
    expect(texto).toContain("Café con medialuna");
    expect(texto).toContain("unos 5 Tucus");
    expect(texto).toContain("Clientes con Tucus de este local hoy: 12.");
    expect(texto).toContain("Saldo del cliente del medio: 40 Tucus.");
  });

  it("sin valor en pesos ni mediana, lo dice y no inventa", () => {
    const texto = mensajeParaMigue({ ...PEDIDO, valorCentavos: null }, REGLA, { ...LOCAL, saldoMediano: null });
    expect(texto).toContain("no dijo cuánto vale");
    expect(texto).not.toContain("cliente del medio");
  });

  it("acepta una respuesta bien formada", () => {
    const json = JSON.stringify({ tucus_sugeridos: 40, rango_minimo: 30, rango_maximo: 50, explicacion: "Es justo." });
    expect(leerRespuestaDeMigue(json)).toEqual({ tucus: 40, minimo: 30, maximo: 50, explicacion: "Es justo." });
  });

  it("rechaza lo que no cierra", () => {
    expect(leerRespuestaDeMigue("no es json")).toBeNull();
    const fueraDeRango = { tucus_sugeridos: 60, rango_minimo: 30, rango_maximo: 50, explicacion: "x" };
    expect(leerRespuestaDeMigue(JSON.stringify(fueraDeRango))).toBeNull();
    const cero = { tucus_sugeridos: 0, rango_minimo: 0, rango_maximo: 0, explicacion: "x" };
    expect(leerRespuestaDeMigue(JSON.stringify(cero))).toBeNull();
  });
});
