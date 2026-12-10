import { describe, expect, it } from "vitest";

import { RUBROS as RUBROS_DE_EJEMPLO } from "@/lib/ejemplos";
import {
  opcionesDe,
  PLANTAS,
  RUBROS,
  ubicacionDeLocal,
} from "@/lib/etiquetas";

describe("etiquetas de los rubros", () => {
  it("se escriben igual que en las páginas de presentación", () => {
    // El prototipo (`ejemplos.ts`) y el directorio real tienen que llamar a
    // cada rubro de la misma manera. «Otros» sólo existe en la base.
    const deLaBase = Object.values(RUBROS);

    for (const rubro of RUBROS_DE_EJEMPLO) {
      expect(deLaBase).toContain(rubro);
    }
    expect(deLaBase).toHaveLength(RUBROS_DE_EJEMPLO.length + 1);
    expect(RUBROS.OTROS).toBe("Otros");
  });
});

describe("opcionesDe", () => {
  it("arma las opciones de un select, en el orden declarado", () => {
    expect(opcionesDe(PLANTAS)).toEqual([
      { valor: "BAJA", etiqueta: "Planta baja" },
      { valor: "ALTA", etiqueta: "Planta alta" },
    ]);
  });
});

describe("ubicacionDeLocal", () => {
  it("antepone «Local» a un número de puesto", () => {
    expect(ubicacionDeLocal("BAJA", "12")).toBe("Planta baja · Local 12");
    expect(ubicacionDeLocal("ALTA", " 04 ")).toBe("Planta alta · Local 04");
  });

  it("deja como está un puesto que ya dice qué es", () => {
    expect(ubicacionDeLocal("ALTA", "Isla 3")).toBe("Planta alta · Isla 3");
  });

  it("sin número queda sólo la planta", () => {
    expect(ubicacionDeLocal("BAJA", "  ")).toBe("Planta baja");
  });
});
