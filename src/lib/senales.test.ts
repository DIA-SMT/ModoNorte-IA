import { describe, expect, it } from "vitest";

import {
  comerciosConMuchasAnulaciones,
  paresConMuchosCanjes,
  type CanjeParaSenales,
} from "@/lib/senales";

const HORA = 60 * 60 * 1000;
const BASE = Date.UTC(2026, 11, 10, 12, 0, 0);

function canje(
  usuarioId: string,
  comercioId: string,
  horas: number,
  estado: CanjeParaSenales["estado"] = "CANJEADO",
): CanjeParaSenales {
  return { usuarioId, comercioId, estado, canjeadoEn: new Date(BASE + horas * HORA) };
}

describe("paresConMuchosCanjes", () => {
  it("cinco canjes del mismo vecino en el mismo local en un día", () => {
    const canjes = [0, 1, 2, 3, 4].map((h) => canje("ana", "bar", h));

    expect(paresConMuchosCanjes(canjes)).toEqual([
      {
        usuarioId: "ana",
        comercioId: "bar",
        cantidad: 5,
        desde: new Date(BASE),
        hasta: new Date(BASE + 4 * HORA),
      },
    ]);
  });

  it("cuatro no alcanzan", () => {
    const canjes = [0, 1, 2, 3].map((h) => canje("ana", "bar", h));
    expect(paresConMuchosCanjes(canjes)).toEqual([]);
  });

  it("cinco repartidos en una semana no son «en poco tiempo»", () => {
    const canjes = [0, 30, 60, 90, 120].map((h) => canje("ana", "bar", h));
    expect(paresConMuchosCanjes(canjes)).toEqual([]);
  });

  it("la ventana es deslizante: no depende de dónde cae la medianoche", () => {
    // Uno suelto, y cinco entre la hora 40 y la 50.
    const canjes = [0, 40, 42, 44, 46, 50].map((h) => canje("ana", "bar", h));
    const [par] = paresConMuchosCanjes(canjes);

    expect(par?.cantidad).toBe(5);
    expect(par?.desde).toEqual(new Date(BASE + 40 * HORA));
  });

  it("el borde de las 24 horas justas queda afuera", () => {
    const canjes = [0, 1, 2, 3, 24].map((h) => canje("ana", "bar", h));
    expect(paresConMuchosCanjes(canjes)).toEqual([]);
  });

  it("no mezcla vecinos ni locales distintos", () => {
    const canjes = [
      canje("ana", "bar", 0),
      canje("ana", "bar", 1),
      canje("ana", "bar", 2),
      canje("ana", "kiosco", 3),
      canje("beto", "bar", 4),
      canje("beto", "bar", 5),
    ];
    expect(paresConMuchosCanjes(canjes)).toEqual([]);
  });

  it("cuentan también los que después se anularon", () => {
    const canjes = [0, 1, 2, 3, 4].map((h) =>
      canje("ana", "bar", h, h % 2 ? "ANULADO" : "CANJEADO"),
    );
    expect(paresConMuchosCanjes(canjes)).toHaveLength(1);
  });

  it("no depende del orden en que llegan", () => {
    const canjes = [4, 0, 3, 1, 2].map((h) => canje("ana", "bar", h));
    expect(paresConMuchosCanjes(canjes)[0]?.cantidad).toBe(5);
  });
});

describe("comerciosConMuchasAnulaciones", () => {
  it("tres de diez anulados ya se informa", () => {
    const canjes = Array.from({ length: 10 }, (_, i) =>
      canje(`v${i}`, "bar", i, i < 3 ? "ANULADO" : "CANJEADO"),
    );

    expect(comerciosConMuchasAnulaciones(canjes)).toEqual([
      { comercioId: "bar", confirmados: 10, anulados: 3, proporcion: 0.3 },
    ]);
  });

  it("dos de diez, no", () => {
    const canjes = Array.from({ length: 10 }, (_, i) =>
      canje(`v${i}`, "bar", i, i < 2 ? "ANULADO" : "CANJEADO"),
    );
    expect(comerciosConMuchasAnulaciones(canjes)).toEqual([]);
  });

  it("con pocos canjes una anulación no es un patrón", () => {
    const canjes = [
      canje("ana", "bar", 0, "ANULADO"),
      canje("beto", "bar", 1, "ANULADO"),
      canje("caro", "bar", 2),
    ];
    expect(comerciosConMuchasAnulaciones(canjes)).toEqual([]);
  });

  it("ordena del peor al menos malo", () => {
    const canjes = [
      ...Array.from({ length: 6 }, (_, i) =>
        canje(`v${i}`, "bar", i, i < 2 ? "ANULADO" : "CANJEADO"),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        canje(`v${i}`, "kiosco", i, i < 4 ? "ANULADO" : "CANJEADO"),
      ),
    ];

    expect(
      comerciosConMuchasAnulaciones(canjes).map((c) => c.comercioId),
    ).toEqual(["kiosco", "bar"]);
  });
});
