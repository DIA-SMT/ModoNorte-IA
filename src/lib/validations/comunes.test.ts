import { describe, expect, it } from "vitest";

import { texto } from "@/lib/validations/comunes";

const errorDe = (esquema: ReturnType<typeof texto>, valor: unknown) => {
  const resultado = esquema.safeParse(valor);
  // Todos juntos, como los muestra el formulario.
  return resultado.success
    ? null
    : resultado.error.issues.map(({ message }) => message).join(" ");
};

describe("texto obligatorio", () => {
  const titulo = texto(3, 10, "El título");

  it("a un campo vacío le pide que se complete, sin contar caracteres", () => {
    for (const vacio of ["", "   ", undefined]) {
      expect(errorDe(titulo, vacio)).toBe("Completá el título.");
    }
  });

  it("a uno corto le dice cuánto falta, y a uno largo cuánto sobra", () => {
    expect(errorDe(titulo, "ab")).toBe("El título debe tener al menos 3 caracteres.");
    expect(errorDe(titulo, "a".repeat(11))).toBe("El título no puede superar los 10 caracteres.");
  });

  it("deja pasar lo que está bien, recortado", () => {
    expect(titulo.parse("  Pan  ")).toBe("Pan");
  });
});
