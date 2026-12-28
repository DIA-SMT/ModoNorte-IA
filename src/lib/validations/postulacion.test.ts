import { describe, expect, it } from "vitest";

import { postulacionSchema } from "@/lib/validations/postulacion";

const BUENA = {
  responsable: "Juana Prueba",
  documento: "30.123.456",
  email: " Juana@Ejemplo.invalid ",
  whatsapp: "381 512-3456",
  nombre: "Fiambrería de Prueba",
  rubro: "ALMACEN_Y_FIAMBRERIA",
  descripcion: "Quesos y fiambres de la zona.",
  instagram: "",
  planta: "",
  numeroLocal: "",
  aceptaCondiciones: "on",
};

const errores = (cambios: Record<string, unknown>) => {
  const r = postulacionSchema.safeParse({ ...BUENA, ...cambios });
  return r.success ? {} : r.error.flatten().fieldErrors;
};

describe("la postulación de un local", () => {
  it("se puede mandar sin tener un puesto, y normaliza lo escrito", () => {
    const datos = postulacionSchema.parse(BUENA);
    expect(datos).toMatchObject({
      planta: null,
      numeroLocal: null,
      instagram: null,
      documento: "30123456",
      email: "juana@ejemplo.invalid",
      whatsapp: "5493815123456",
    });
  });

  it("acepta el puesto si lo dicen, y no una planta inventada", () => {
    expect(errores({ planta: "ALTA", numeroLocal: "Isla 3" })).toEqual({});
    expect(errores({ planta: "SUBSUELO" })).toHaveProperty("planta");
  });

  it("pide el documento, con un solo mensaje por error", () => {
    expect(errores({ documento: "" }).documento).toEqual([
      "Escribí tu DNI o tu CUIL.",
    ]);
    expect(errores({ documento: "123" }).documento).toHaveLength(1);
  });

  it.each(["responsable", "email", "whatsapp", "nombre", "rubro", "descripcion"])(
    "exige %s",
    (campo) => expect(errores({ [campo]: "" })).toHaveProperty(campo),
  );

  it("exige aceptar cómo se usan los datos", () => {
    expect(errores({ aceptaCondiciones: null })).toHaveProperty(
      "aceptaCondiciones",
    );
  });
});
