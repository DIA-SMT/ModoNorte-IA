import { describe, expect, it } from "vitest";

import {
  conCambios,
  leerDatosDeCambio,
  mismosDatos,
  migueLaMira,
  separarCambios,
  sigueVigente,
  traeContacto,
  vaPorPersona,
  type FichaPublica,
} from "@/lib/revision-reglas";

const PUBLICADA: FichaPublica = {
  nombre: "Fiambrería Norte",
  rubro: "ALMACEN_Y_FIAMBRERIA",
  planta: "BAJA",
  numeroLocal: "12",
  descripcion: "Quesos y fiambres de la zona.",
  horarios: "Lunes a sábado de 9 a 13",
  whatsapp: "5493815550000",
  telefono: null,
  instagram: null,
  sitioWeb: null,
  logo: "comercios/x/logo.webp",
  imagenPortada: null,
};

describe("separarCambios", () => {
  it("sin diferencias no hay nada que hacer", () => {
    expect(separarCambios(PUBLICADA, { ...PUBLICADA })).toEqual({
      directo: {},
      aRevisar: {},
    });
  });

  it("agrupa lo nuevo por sección, sólo con lo que cambió", () => {
    const { directo, aRevisar } = separarCambios(PUBLICADA, {
      ...PUBLICADA,
      nombre: "Otro nombre",
      telefono: "3815551111",
      descripcion: "Otra descripción.",
    });
    expect(directo).toEqual({});
    expect(aRevisar).toEqual({
      IDENTIDAD: { nombre: "Otro nombre" },
      CONTACTO: { telefono: "3815551111" },
      TEXTOS: { descripcion: "Otra descripción." },
    });
  });

  it("quitar un dato no espera a nadie", () => {
    const { directo, aRevisar } = separarCambios(PUBLICADA, {
      ...PUBLICADA,
      whatsapp: null,
      logo: null,
    });
    expect(directo).toEqual({ whatsapp: null, logo: null });
    expect(aRevisar).toEqual({});
  });
});

describe("quién mira qué", () => {
  it("el nombre y el contacto los mira siempre una persona", () => {
    expect(migueLaMira("IDENTIDAD")).toBe(false);
    expect(migueLaMira("CONTACTO")).toBe(false);
    expect(
      ["TEXTOS", "LOGO", "PORTADA"].every((s) => migueLaMira(s as "LOGO")),
    ).toBe(true);
  });

  it("la penitencia de Migue se termina", () => {
    const hasta = new Date("2027-01-10T12:00:00Z");
    expect(vaPorPersona(hasta, new Date("2027-01-10T11:59:00Z"))).toBe(true);
    expect(vaPorPersona(hasta, hasta)).toBe(false);
    expect(vaPorPersona(null, hasta)).toBe(false);
  });
});

describe("leerDatosDeCambio", () => {
  it("deja sólo los campos de su sección", () => {
    expect(
      leerDatosDeCambio("LOGO", { logo: "a.webp", whatsapp: "549381" }),
    ).toEqual({ logo: "a.webp" });
  });

  it("lo que no se entiende o no trae nada es null", () => {
    expect(leerDatosDeCambio("LOGO", { whatsapp: "549381" })).toBeNull();
    expect(leerDatosDeCambio("IDENTIDAD", { rubro: "NO_EXISTE" })).toBeNull();
    expect(leerDatosDeCambio("TEXTOS", null)).toBeNull();
    // Un dato obligatorio no se puede dejar vacío por esta vía.
    expect(leerDatosDeCambio("IDENTIDAD", { nombre: null })).toBeNull();
  });
});

describe("conCambios, mismosDatos y sigueVigente", () => {
  it("pone lo que espera encima de lo publicado, sin tocarlo", () => {
    const vista = conCambios(PUBLICADA, [
      { seccion: "TEXTOS", datos: { descripcion: "Nueva descripción." } },
    ]);
    expect(vista.descripcion).toBe("Nueva descripción.");
    expect(PUBLICADA.descripcion).toBe("Quesos y fiambres de la zona.");
  });

  it("compara campo por campo", () => {
    expect(mismosDatos({ nombre: "A" }, { nombre: "A" })).toBe(true);
    expect(
      mismosDatos({ nombre: "A" }, { nombre: "A", numeroLocal: "1" }),
    ).toBe(false);
    expect(sigueVigente(PUBLICADA, { numeroLocal: "12" })).toBe(true);
    expect(sigueVigente(PUBLICADA, { numeroLocal: "13" })).toBe(false);
  });
});

describe("traeContacto", () => {
  it.each([
    "Escribime al 381 555-1234",
    "Llamá al (0381) 4551234",
    "Seguinos en @fiambres",
    "Mirá www.algo.com",
    "Entrá a fiambres.com.ar y pedí",
    "hola@correo.com",
  ])("lo encuentra: %s", (texto) => expect(traeContacto(texto)).toBe(true));

  it.each([
    "Lunes a viernes de 9 a 13 y de 17 a 21",
    "Lun a vie 8:30 a 13:00 / 17:00 a 21:00",
    "Desde 1939 en el Mercado, más de 20 quesos",
    "Quesos, fiambres y picadas.Todo de la zona",
  ])("no se confunde: %s", (texto) => expect(traeContacto(texto)).toBe(false));
});
