import { describe, expect, it } from "vitest";

import {
  altaConResponsableSchema,
  altaDeComercioSchema,
  fichaDeComercioSchema,
} from "@/lib/validations/comercio";

const ALTA = {
  nombre: "Fiambrería Norte",
  rubro: "ALMACEN_Y_FIAMBRERIA",
  descripcion: "Quesos y fiambres de la zona.",
  planta: "BAJA",
  numeroLocal: "12",
  whatsapp: "381 555 1234",
  aceptaCondiciones: "on",
};

describe("el alta corta", () => {
  it("alcanza con lo básico", () => {
    expect(altaDeComercioSchema.safeParse(ALTA).success).toBe(true);
  });

  it("el WhatsApp y las condiciones son obligatorios", () => {
    for (const falta of ["whatsapp", "aceptaCondiciones"] as const) {
      const leido = altaDeComercioSchema.safeParse({ ...ALTA, [falta]: "" });
      expect(leido.error?.flatten().fieldErrors[falta]).toBeDefined();
    }
  });

  it("de una cuenta de CiDiTuc no se lee el responsable del formulario", () => {
    const leido = altaDeComercioSchema.parse({
      ...ALTA,
      responsable: "Otra Persona",
    });
    expect(leido).not.toHaveProperty("responsable");
  });

  it("sin CiDiTuc, el responsable se pide", () => {
    expect(altaConResponsableSchema.safeParse(ALTA).success).toBe(false);
    expect(
      altaConResponsableSchema.safeParse({ ...ALTA, responsable: "Ana Ruiz" })
        .success,
    ).toBe(true);
  });
});

it("los saltos de línea del navegador no cuentan como un cambio", () => {
  const { descripcion } = fichaDeComercioSchema
    .pick({ descripcion: true })
    .parse({
      descripcion: "Quesos de la zona.\r\nY picadas.",
    });
  expect(descripcion).toBe("Quesos de la zona.\nY picadas.");
});
