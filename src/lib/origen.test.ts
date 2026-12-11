import { describe, expect, it } from "vitest";

import { origenPublico } from "@/lib/origen";

/**
 * De acá sale la dirección que va adentro del QR de un canje. Si se deja
 * torcer por una cabecera, el QR de un vecino manda al comerciante a otro
 * sitio con el código puesto.
 */

function cabeceras(valores: Record<string, string>) {
  return { get: (nombre: string) => valores[nombre] ?? null };
}

describe("origenPublico", () => {
  it("prefiere la variable, y se queda sólo con el origen", () => {
    expect(
      origenPublico(
        "https://mercado.smt.gob.ar/algo?x=1",
        cabeceras({ host: "localhost:3004" }),
      ),
    ).toBe("https://mercado.smt.gob.ar");
  });

  it("con la variable definida, las cabeceras no pesan", () => {
    expect(
      origenPublico(
        "https://mercado.smt.gob.ar",
        cabeceras({ "x-forwarded-host": "otro.sitio", host: "otro.sitio" }),
      ),
    ).toBe("https://mercado.smt.gob.ar");
  });

  it("si la variable quedó en localhost y se entra por un dominio, vale el dominio", () => {
    expect(
      origenPublico(
        "http://localhost:3004",
        cabeceras({
          "x-forwarded-host": "mercado.smt.gob.ar",
          "x-forwarded-proto": "https",
          host: "localhost:3004",
        }),
      ),
    ).toBe("https://mercado.smt.gob.ar");
    // En desarrollo, donde todo es localhost, vale la variable.
    expect(
      origenPublico("http://localhost:3004", cabeceras({ host: "127.0.0.1:3004" })),
    ).toBe("http://localhost:3004");
    // Y un host mal formado no la desplaza.
    expect(
      origenPublico("http://localhost:3004", cabeceras({ host: "otro sitio" })),
    ).toBe("http://localhost:3004");
  });

  it("sin variable usa el host reenviado por el proxy", () => {
    expect(
      origenPublico(
        undefined,
        cabeceras({
          "x-forwarded-host": "mercado.smt.gob.ar",
          "x-forwarded-proto": "https",
          host: "localhost:3004",
        }),
      ),
    ).toBe("https://mercado.smt.gob.ar");
  });

  it("sin proxy usa el host, con http sólo en local", () => {
    expect(origenPublico("", cabeceras({ host: "localhost:3004" }))).toBe(
      "http://localhost:3004",
    );
    expect(origenPublico("", cabeceras({ host: "mercado.smt.gob.ar" }))).toBe(
      "https://mercado.smt.gob.ar",
    );
  });

  it("de una cabecera con varios valores toma el primero", () => {
    expect(
      origenPublico(
        undefined,
        cabeceras({
          "x-forwarded-host": "mercado.smt.gob.ar, interno",
          "x-forwarded-proto": "https, http",
        }),
      ),
    ).toBe("https://mercado.smt.gob.ar");
  });

  it("ignora una variable que no es una URL http", () => {
    for (const variable of ["mercado", "javascript:alert(1)", "ftp://x.y"]) {
      expect(origenPublico(variable, cabeceras({ host: "localhost:3004" }))).toBe(
        "http://localhost:3004",
      );
    }
  });

  it("no arma nada con un host que no tiene forma de host", () => {
    for (const host of [
      "",
      "otro.sitio/ruta",
      "usuario@otro.sitio",
      "otro sitio",
      "otro.sitio?x",
      "otro.sitio#x",
      "-raro",
    ]) {
      expect(origenPublico(undefined, cabeceras({ host })), host).toBeNull();
    }
  });
});
