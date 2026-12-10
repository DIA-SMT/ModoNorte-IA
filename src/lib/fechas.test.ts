import { describe, expect, it } from "vitest";

import { fechaLarga, horaDelDia, textoDesde, textoHasta } from "@/lib/fechas";

/**
 * Lo que se prueba acá es que la fecha no dependa de dónde corre el servidor:
 * todos los instantes están escritos en UTC y lo esperado, en hora de Tucumán
 * (UTC−3).
 */

const AHORA = new Date("2026-12-10T15:00:00.000Z");

describe("fechaLarga", () => {
  it("escribe el día y el mes en castellano", () => {
    expect(fechaLarga(new Date("2026-12-31T15:00:00.000Z"), AHORA)).toBe(
      "31 de diciembre",
    );
  });

  it("usa el día de Tucumán y no el de UTC", () => {
    // Las 02:00 UTC del 1 de enero son las 23:00 del 31 de diciembre acá.
    expect(fechaLarga(new Date("2027-01-01T02:00:00.000Z"), AHORA)).toBe(
      "31 de diciembre",
    );
  });

  it("agrega el año cuando no es el que corre", () => {
    expect(fechaLarga(new Date("2027-01-15T15:00:00.000Z"), AHORA)).toBe(
      "15 de enero de 2027",
    );
  });
});

describe("horaDelDia", () => {
  it("da la hora de Tucumán en 24 horas", () => {
    expect(horaDelDia(new Date("2026-12-10T00:00:00.000Z"))).toBe("21:00");
    expect(horaDelDia(new Date("2026-12-10T03:00:00.000Z"))).toBe("00:00");
    expect(horaDelDia(new Date("2026-12-10T12:05:00.000Z"))).toBe("09:05");
  });
});

describe("textoHasta", () => {
  it("un final a las 23:59 es ese día, sin hora", () => {
    const hasta = new Date("2027-01-01T02:59:59.000Z");
    expect(textoHasta(hasta, AHORA)).toBe("Hasta el 31 de diciembre");
    expect(textoHasta(hasta, AHORA, { conHora: true })).toBe(
      "Hasta el 31 de diciembre",
    );
  });

  it("un final justo a la medianoche es el día anterior", () => {
    // Las 00:00 del 1 de enero en Tucumán: lo que se quiso decir es «todo el 31».
    const hasta = new Date("2027-01-01T03:00:00.000Z");
    expect(textoHasta(hasta, AHORA, { conHora: true })).toBe(
      "Hasta el 31 de diciembre",
    );
  });

  it("un final a media tarde lleva la hora sólo si se la piden", () => {
    // Medianoche UTC, que es como guarda las fechas el seed: 21 h del día antes.
    const hasta = new Date("2026-12-20T00:00:00.000Z");
    expect(textoHasta(hasta, AHORA)).toBe("Hasta el 19 de diciembre");
    expect(textoHasta(hasta, AHORA, { conHora: true })).toBe(
      "Hasta el 19 de diciembre, a las 21:00 h",
    );
  });
});

describe("textoDesde", () => {
  it("un comienzo a la medianoche es ese día, sin hora", () => {
    expect(textoDesde(new Date("2026-12-15T03:00:00.000Z"), AHORA)).toBe(
      "Desde el 15 de diciembre",
    );
  });

  it("un comienzo a otra hora la dice", () => {
    expect(textoDesde(new Date("2026-12-15T12:00:00.000Z"), AHORA)).toBe(
      "Desde el 15 de diciembre, a las 09:00 h",
    );
  });
});
