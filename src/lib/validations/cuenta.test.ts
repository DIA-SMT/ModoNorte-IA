import { describe, expect, it } from "vitest";

import { CLAVE_MAXIMA, CLAVE_MINIMA } from "@/lib/claves";
import {
  cambioDeClaveSchema,
  cuentaNuevaSchema,
} from "@/lib/validations/cuenta";

/**
 * Lo que la administración carga al crear una cuenta, y el cambio de clave.
 *
 * El documento es el caso delicado: es la identidad con la que esa persona va
 * a entrar por CiDiTuc a ESA cuenta. Uno mal guardado no da un error: le abre
 * la cuenta a otra persona, o no se la abre a su dueña.
 */

const BASE = { nombre: "Ana Local", email: "ana@ejemplo.com" };

describe("cuentaNuevaSchema", () => {
  it("normaliza el nombre y el correo como el resto de la plataforma", () => {
    const cuenta = cuentaNuevaSchema.parse({
      nombre: "  Ana Local  ",
      email: "  Ana.Local@Ejemplo.COM ",
      documento: "",
    });

    expect(cuenta).toEqual({
      nombre: "Ana Local",
      email: "ana.local@ejemplo.com",
      documento: null,
    });
  });

  it("el documento es opcional: vacío o ausente es null", () => {
    expect(cuentaNuevaSchema.parse({ ...BASE, documento: "" }).documento).toBeNull();
    expect(cuentaNuevaSchema.parse({ ...BASE, documento: "   " }).documento).toBeNull();
    expect(cuentaNuevaSchema.parse(BASE).documento).toBeNull();
  });

  it("guarda el documento en dígitos, se lo escriba como se lo escriba", () => {
    const documento = (valor: string) =>
      cuentaNuevaSchema.parse({ ...BASE, documento: valor }).documento;

    expect(documento("20-12345678-6")).toBe("20123456786");
    expect(documento("20123456786")).toBe("20123456786");
    expect(documento("12.345.678")).toBe("12345678");
    expect(documento("1234567")).toBe("1234567");
  });

  it("un CUIL con el dígito verificador mal no pasa", () => {
    expect(
      cuentaNuevaSchema.safeParse({ ...BASE, documento: "20-12345678-5" }).success,
    ).toBe(false);
  });

  it("no acepta lo que no es un DNI ni un CUIL", () => {
    for (const valor of ["123", "123456789", "1234567890", "abc", "12a45678", "00000000"]) {
      expect(
        cuentaNuevaSchema.safeParse({ ...BASE, documento: valor }).success,
        valor,
      ).toBe(false);
    }
  });

  it("pide nombre y un correo de verdad", () => {
    expect(cuentaNuevaSchema.safeParse({ ...BASE, nombre: "A" }).success).toBe(false);
    expect(cuentaNuevaSchema.safeParse({ ...BASE, email: "ana" }).success).toBe(false);
    expect(cuentaNuevaSchema.safeParse({ nombre: "Ana Local" }).success).toBe(false);
  });

  it("no tiene un campo de contraseña: la clave la genera el sistema", () => {
    const cuenta = cuentaNuevaSchema.parse({
      ...BASE,
      password: "la-que-quiera-el-administrador",
      rol: "ADMIN",
    });

    expect(cuenta).not.toHaveProperty("password");
    // Tampoco se puede elegir el rol: la cuenta nace VECINO.
    expect(cuenta).not.toHaveProperty("rol");
  });
});

describe("cambioDeClaveSchema", () => {
  const nueva = "x".repeat(CLAVE_MINIMA);
  const errores = (datos: Record<string, string>) => {
    const resultado = cambioDeClaveSchema.safeParse(datos);
    return resultado.success ? {} : resultado.error.flatten().fieldErrors;
  };

  it("acepta una nueva del largo mínimo y del máximo", () => {
    expect(
      cambioDeClaveSchema.safeParse({ actual: "vieja", nueva, repetida: nueva }).success,
    ).toBe(true);

    const larga = "x".repeat(CLAVE_MAXIMA);
    expect(
      cambioDeClaveSchema.safeParse({ actual: "vieja", nueva: larga, repetida: larga })
        .success,
    ).toBe(true);
  });

  it("rechaza una nueva corta o desmedida, en su campo", () => {
    const corta = "x".repeat(CLAVE_MINIMA - 1);
    expect(errores({ actual: "vieja", nueva: corta, repetida: corta }).nueva).toBeTruthy();

    const larga = "x".repeat(CLAVE_MAXIMA + 1);
    expect(errores({ actual: "vieja", nueva: larga, repetida: larga }).nueva).toBeTruthy();
  });

  it("rechaza una nueva igual a la actual", () => {
    expect(errores({ actual: nueva, nueva, repetida: nueva }).nueva).toBeTruthy();
  });

  it("rechaza una repetición distinta, en su campo", () => {
    const fallas = errores({ actual: "vieja", nueva, repetida: `${nueva}!` });
    expect(fallas.repetida).toBeTruthy();
    expect(fallas.nueva).toBeUndefined();
  });

  it("exige la clave actual", () => {
    expect(errores({ actual: "", nueva, repetida: nueva }).actual).toBeTruthy();
    expect(errores({ nueva, repetida: nueva }).actual).toBeTruthy();
  });

  it("no recorta la nueva: un espacio al final es parte de la clave", () => {
    const conEspacio = `${nueva} `;
    const datos = cambioDeClaveSchema.parse({
      actual: "vieja",
      nueva: conEspacio,
      repetida: conEspacio,
    });
    expect(datos.nueva).toBe(conEspacio);
  });
});
