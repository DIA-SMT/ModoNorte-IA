import { describe, expect, it } from "vitest";

import { RUBROS as RUBROS_DE_EJEMPLO } from "@/lib/ejemplos";
import { opcionesDe, PLANTAS, RUBROS } from "@/lib/etiquetas";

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
