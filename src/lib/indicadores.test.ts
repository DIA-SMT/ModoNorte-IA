import { describe, expect, it } from "vitest";

import { cifraPublica, origenDeLosDatos } from "@/lib/indicadores";

describe("cifraPublica", () => {
  it("de 1 a 4 no se publica el número", () => {
    for (const cantidad of [1, 2, 3, 4]) {
      expect(cifraPublica(cantidad)).toEqual({
        valor: null,
        texto: "menos de 5",
      });
    }
  });

  it("el cero se publica: no habla de nadie", () => {
    expect(cifraPublica(0)).toEqual({ valor: 0, texto: "0" });
  });

  it("desde 5 va exacto", () => {
    expect(cifraPublica(5)).toEqual({ valor: 5, texto: "5" });
    expect(cifraPublica(1240).valor).toBe(1240);
  });

  it("un valor raro no rompe ni publica de más", () => {
    expect(cifraPublica(-3)).toEqual({ valor: 0, texto: "0" });
    expect(cifraPublica(4.9).valor).toBeNull();
  });
});

describe("origenDeLosDatos", () => {
  it("sin comercios aprobados no hay nada que medir", () => {
    expect(origenDeLosDatos({ reales: 0, deEjemplo: 0 })).toBe("vacio");
  });

  it("sólo ejemplos: se muestran, avisando", () => {
    expect(origenDeLosDatos({ reales: 0, deEjemplo: 8 })).toBe("ejemplos");
  });

  it("con uno real, los de ejemplo dejan de contar", () => {
    expect(origenDeLosDatos({ reales: 1, deEjemplo: 8 })).toBe("reales");
  });
});
