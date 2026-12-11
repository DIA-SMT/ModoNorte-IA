import { describe, expect, it } from "vitest";

import {
  aFechaHoraLocal,
  desdeFechaHoraLocal,
  fechaLarga,
  fechaYHora,
  horaDelDia,
  textoDeCuentaRegresiva,
  textoDesde,
  textoHasta,
  vigenciaPorDefecto,
} from "@/lib/fechas";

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

describe("aFechaHoraLocal y desdeFechaHoraLocal", () => {
  it("leen el texto del formulario en hora de Tucumán, no en la del servidor", () => {
    // Las 23:59 del 31 de diciembre acá son las 02:59 UTC del 1 de enero.
    expect(desdeFechaHoraLocal("2026-12-31T23:59")?.toISOString()).toBe(
      "2027-01-01T02:59:00.000Z",
    );
    expect(desdeFechaHoraLocal("2026-12-10T00:00")?.toISOString()).toBe(
      "2026-12-10T03:00:00.000Z",
    );
  });

  it("escriben un instante como lo muestra el campo", () => {
    expect(aFechaHoraLocal(new Date("2027-01-01T02:59:59.000Z"))).toBe(
      "2026-12-31T23:59",
    );
    expect(aFechaHoraLocal(new Date("2026-12-10T03:00:00.000Z"))).toBe(
      "2026-12-10T00:00",
    );
  });

  it("ida y vuelta dan lo mismo", () => {
    for (const texto of [
      "2026-01-01T00:00",
      "2026-06-15T12:30",
      "2028-02-29T21:00",
      "2026-12-31T23:59",
    ]) {
      const instante = desdeFechaHoraLocal(texto);
      expect(instante, texto).not.toBeNull();
      expect(aFechaHoraLocal(instante as Date), texto).toBe(texto);
    }
  });

  it("aceptan los segundos, que algunos navegadores mandan", () => {
    expect(desdeFechaHoraLocal("2026-12-31T23:59:30")?.toISOString()).toBe(
      "2027-01-01T02:59:30.000Z",
    );
  });

  it("rechazan lo que no es una fecha y hora que exista", () => {
    for (const texto of [
      "",
      "2026-12-31",
      "31/12/2026 23:59",
      "2026-02-30T10:00",
      "2027-02-29T10:00",
      "2026-13-01T10:00",
      "2026-12-31T24:00",
      "2026-12-31T23:60",
      "0002-12-31T23:59",
      "2026-12-31T23:59Z",
    ]) {
      expect(desdeFechaHoraLocal(texto), texto).toBeNull();
    }
  });
});

describe("vigenciaPorDefecto", () => {
  it("arranca hoy y termina a las 23:59, contando los días en Tucumán", () => {
    // Las 01:30 UTC del 11 son todavía las 22:30 del 10 acá.
    expect(vigenciaPorDefecto(new Date("2026-12-11T01:30:00.000Z"))).toEqual({
      desde: "2026-12-10T00:00",
      hasta: "2027-01-09T23:59",
    });
  });
});

describe("fechaYHora", () => {
  it("escribe el día y la hora de Tucumán", () => {
    // Las 01:30 UTC del 11 son las 22:30 del 10 acá.
    expect(fechaYHora(new Date("2026-12-11T01:30:00.000Z"), AHORA)).toBe(
      "10 de diciembre, 22:30 h",
    );
  });

  it("lleva el año cuando no es el que corre", () => {
    expect(fechaYHora(new Date("2027-01-05T13:05:00.000Z"), AHORA)).toBe(
      "5 de enero de 2027, 10:05 h",
    );
  });
});

describe("textoDeCuentaRegresiva", () => {
  it("escribe minutos y segundos", () => {
    expect(textoDeCuentaRegresiva(10 * 60 * 1000)).toBe("10:00");
    expect(textoDeCuentaRegresiva(545_000)).toBe("9:05");
    expect(textoDeCuentaRegresiva(59_000)).toBe("0:59");
  });

  it("redondea para arriba: no dice 0:00 mientras quede algo", () => {
    expect(textoDeCuentaRegresiva(1)).toBe("0:01");
    expect(textoDeCuentaRegresiva(1001)).toBe("0:02");
  });

  it("nunca es negativo", () => {
    expect(textoDeCuentaRegresiva(0)).toBe("0:00");
    expect(textoDeCuentaRegresiva(-5000)).toBe("0:00");
  });
});
