import { describe, expect, it } from "vitest";

import {
  esSlug,
  esUuid,
  hrefDeListado,
  LARGO_MAXIMO_BUSQUEDA,
  leerBusqueda,
  leerOpcion,
  leerPlanta,
  leerRubro,
} from "@/lib/filtros-publicos";

/**
 * Todo lo que entra por acá lo escribe quien quiera en la barra de direcciones.
 * Lo que se prueba es que un valor raro se ignore en vez de llegar a la base.
 */

describe("leerRubro y leerPlanta", () => {
  it("aceptan los valores del enum", () => {
    expect(leerRubro("GASTRONOMIA")).toBe("GASTRONOMIA");
    expect(leerRubro(["HOGAR", "OTROS"])).toBe("HOGAR");
    expect(leerPlanta("ALTA")).toBe("ALTA");
  });

  it("ignoran cualquier otra cosa", () => {
    for (const raro of [undefined, "", "NO_EXISTE", "gastronomia", "Gastronomía"]) {
      expect(leerRubro(raro), String(raro)).toBeUndefined();
    }
    expect(leerPlanta("MEDIA")).toBeUndefined();
  });

  it("no confunden una propiedad heredada con un valor del enum", () => {
    for (const heredada of ["toString", "constructor", "__proto__", "hasOwnProperty"]) {
      expect(leerRubro(heredada), heredada).toBeUndefined();
      expect(leerPlanta(heredada), heredada).toBeUndefined();
    }
  });
});

describe("leerBusqueda", () => {
  it("recorta y junta los espacios", () => {
    expect(leerBusqueda("  pizza   al   corte ")).toBe("pizza al corte");
    expect(leerBusqueda(["café", "otro"])).toBe("café");
  });

  it("sin texto no hay búsqueda", () => {
    expect(leerBusqueda(undefined)).toBe("");
    expect(leerBusqueda("   ")).toBe("");
  });

  it("saca los comodines de LIKE y los caracteres de control", () => {
    expect(leerBusqueda("%%%")).toBe("");
    expect(leerBusqueda("50%_off\\")).toBe("50 off");
    expect(leerBusqueda("piz\u0000za\n\tfría")).toBe("piz za fría");
  });

  it("corta lo que pasa del largo máximo", () => {
    const larga = leerBusqueda("a".repeat(500));
    expect(larga).toHaveLength(LARGO_MAXIMO_BUSQUEDA);
  });
});

describe("esUuid", () => {
  it("reconoce un UUID", () => {
    expect(esUuid("3f2b8c1e-9a47-5d06-b1c2-0e9f8a7b6c5d")).toBe(true);
    expect(esUuid("3F2B8C1E-9A47-5D06-B1C2-0E9F8A7B6C5D")).toBe(true);
  });

  it("rechaza lo que haría lanzar a la base", () => {
    for (const raro of [
      "",
      "no-es-uuid",
      "3f2b8c1e9a475d06b1c20e9f8a7b6c5d",
      "3f2b8c1e-9a47-5d06-b1c2-0e9f8a7b6c5d ",
      "3f2b8c1e-9a47-5d06-b1c2-0e9f8a7b6c5g",
      undefined,
      42,
    ]) {
      expect(esUuid(raro), String(raro)).toBe(false);
    }
  });
});

describe("esSlug", () => {
  it("reconoce los slugs que genera el sitio", () => {
    expect(esSlug("ejemplo-local-12")).toBe(true);
    expect(esSlug("fiambreria")).toBe(true);
  });

  it("rechaza todo lo demás", () => {
    for (const raro of [
      "",
      "Local-12",
      "local--12",
      "-local",
      "local-",
      "local 12",
      "../etc",
      "a".repeat(101),
      undefined,
    ]) {
      expect(esSlug(raro), String(raro)).toBe(false);
    }
  });
});

describe("hrefDeListado", () => {
  it("sin filtros es la ruta pelada", () => {
    expect(hrefDeListado("/beneficios", {})).toBe("/beneficios");
    expect(hrefDeListado("/beneficios", { q: "", pagina: 1 })).toBe("/beneficios");
  });

  it("escribe sólo los filtros que hay", () => {
    expect(
      hrefDeListado("/locales", { rubro: "HOGAR", planta: "ALTA", q: "ropa de cama" }),
    ).toBe("/locales?rubro=HOGAR&planta=ALTA&q=ropa+de+cama");
  });

  it("agrega la página y el ancla", () => {
    expect(
      hrefDeListado("/beneficios", { rubro: "OTROS", pagina: 3 }, "resultados"),
    ).toBe("/beneficios?rubro=OTROS&pagina=3#resultados");
    expect(hrefDeListado("/beneficios", {}, "resultados")).toBe(
      "/beneficios#resultados",
    );
  });
});

describe("leerOpcion", () => {
  const ESTADOS = { PENDIENTE: "Pendiente", APROBADO: "Aprobado" };

  it("acepta sólo las claves del registro", () => {
    expect(leerOpcion("APROBADO", ESTADOS)).toBe("APROBADO");
    expect(leerOpcion("aprobado", ESTADOS)).toBeUndefined();
    expect(leerOpcion("BORRADO", ESTADOS)).toBeUndefined();
    expect(leerOpcion(undefined, ESTADOS)).toBeUndefined();
  });

  it("no toma por opción una propiedad heredada", () => {
    expect(leerOpcion("toString", ESTADOS)).toBeUndefined();
    expect(leerOpcion("__proto__", ESTADOS)).toBeUndefined();
  });

  it("de un parámetro repetido vale el primero", () => {
    expect(leerOpcion(["PENDIENTE", "APROBADO"], ESTADOS)).toBe("PENDIENTE");
  });
});
