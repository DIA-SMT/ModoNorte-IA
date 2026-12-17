import type { EstadoComercio, EstadoCupon } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  camposBloqueados,
  motivoDeBloqueo,
  puedeBorrarse,
  puedeEditarse,
  transicionDeComerciante,
  validarCupo,
  validarVigencia,
} from "@/lib/cupones-reglas";

/**
 * Estas reglas son la autorización fina del panel: qué puede hacer un
 * comerciante con un cupón suyo. Un error acá no rompe una pantalla: deja
 * levantar una pausa municipal o publicar sin estar aprobado.
 */

const ESTADOS: EstadoCupon[] = ["BORRADOR", "PUBLICADO", "PAUSADO", "FINALIZADO"];

function cupon(estado: EstadoCupon, pausadoPorAdmin = false) {
  return { estado, pausadoPorAdmin };
}

function permite(
  desde: EstadoCupon,
  hasta: EstadoCupon,
  comercio: EstadoComercio = "APROBADO",
  pausadoPorAdmin = false,
): boolean {
  return transicionDeComerciante(cupon(desde, pausadoPorAdmin), hasta, comercio)
    .ok;
}

describe("validarVigencia", () => {
  const desde = new Date("2026-12-10T03:00:00.000Z");

  it("acepta un final posterior al comienzo", () => {
    expect(validarVigencia(desde, new Date("2026-12-10T03:00:01.000Z")).ok).toBe(
      true,
    );
  });

  it("rechaza un final igual o anterior", () => {
    expect(validarVigencia(desde, desde).ok).toBe(false);
    expect(validarVigencia(desde, new Date("2026-12-09T03:00:00.000Z")).ok).toBe(
      false,
    );
  });
});

describe("validarCupo", () => {
  it("sin tope siempre vale", () => {
    expect(validarCupo(null, 0).ok).toBe(true);
    expect(validarCupo(null, 500).ok).toBe(true);
  });

  it("se puede dejar justo en lo ya canjeado, o más", () => {
    expect(validarCupo(30, 30).ok).toBe(true);
    expect(validarCupo(31, 30).ok).toBe(true);
    expect(validarCupo(5, 0).ok).toBe(true);
  });

  it("no se puede bajar por debajo de lo ya canjeado", () => {
    const veredicto = validarCupo(10, 30);
    expect(veredicto.ok).toBe(false);
    expect(veredicto.ok === false && veredicto.motivo).toContain("30");
  });
});

describe("transicionDeComerciante", () => {
  it("permite exactamente las transiciones de la tabla", () => {
    const permitidas = new Set([
      "BORRADOR>PUBLICADO",
      "BORRADOR>FINALIZADO",
      "PUBLICADO>PAUSADO",
      "PUBLICADO>FINALIZADO",
      "PAUSADO>PUBLICADO",
      "PAUSADO>FINALIZADO",
    ]);

    for (const desde of ESTADOS) {
      for (const hasta of ESTADOS) {
        expect(permite(desde, hasta), `${desde} → ${hasta}`).toBe(
          permitidas.has(`${desde}>${hasta}`),
        );
      }
    }
  });

  it("FINALIZADO es terminal", () => {
    for (const hasta of ESTADOS) {
      expect(permite("FINALIZADO", hasta), hasta).toBe(false);
    }
  });

  it("nada vuelve a BORRADOR", () => {
    for (const desde of ESTADOS) {
      expect(permite(desde, "BORRADOR"), desde).toBe(false);
    }
  });

  it("sólo un comercio aprobado publica o reanuda", () => {
    for (const comercio of ["PENDIENTE", "RECHAZADO"] as const) {
      expect(permite("BORRADOR", "PUBLICADO", comercio), comercio).toBe(false);
      expect(permite("PAUSADO", "PUBLICADO", comercio), comercio).toBe(false);
    }
  });

  it("sin estar aprobado igual se puede pausar y finalizar", () => {
    for (const comercio of ["PENDIENTE", "RECHAZADO"] as const) {
      expect(permite("PUBLICADO", "PAUSADO", comercio), comercio).toBe(true);
      expect(permite("BORRADOR", "FINALIZADO", comercio), comercio).toBe(true);
      expect(permite("PUBLICADO", "FINALIZADO", comercio), comercio).toBe(true);
    }
  });

  it("con la pausa municipal sólo se puede finalizar", () => {
    // La pausa municipal puede venir con la columna en PAUSADO o en PUBLICADO.
    expect(permite("PAUSADO", "PUBLICADO", "APROBADO", true)).toBe(false);
    expect(permite("PUBLICADO", "PAUSADO", "APROBADO", true)).toBe(false);
    expect(permite("PAUSADO", "FINALIZADO", "APROBADO", true)).toBe(true);
    expect(permite("PUBLICADO", "FINALIZADO", "APROBADO", true)).toBe(true);
  });

  it("explica por qué no, con palabras para la persona", () => {
    const veredicto = transicionDeComerciante(
      cupon("BORRADOR"),
      "PUBLICADO",
      "PENDIENTE",
    );
    expect(veredicto.ok === false && veredicto.motivo).toContain("en revisión");
  });
});

describe("puedeEditarse", () => {
  it("borrador, publicado y pausado por el comerciante se editan", () => {
    for (const estado of ["BORRADOR", "PUBLICADO", "PAUSADO"] as const) {
      expect(puedeEditarse(cupon(estado)).ok, estado).toBe(true);
    }
  });

  it("un finalizado no", () => {
    expect(puedeEditarse(cupon("FINALIZADO")).ok).toBe(false);
  });

  it("uno pausado por la Municipalidad tampoco, esté como esté la columna", () => {
    expect(puedeEditarse(cupon("PAUSADO", true)).ok).toBe(false);
    expect(puedeEditarse(cupon("PUBLICADO", true)).ok).toBe(false);
  });
});

describe("camposBloqueados", () => {
  // El precio en Tucus también: quien pidió el código lo pidió a ese precio.
  const FIJOS = ["titulo", "detalle", "sello", "tucusPorCanje"];

  it("sin canjes ni códigos vigentes se puede cambiar todo", () => {
    expect(
      camposBloqueados({ canjesRealizados: 0, codigosVigentes: 0 }),
    ).toEqual([]);
  });

  it("con un canje ya no cambian el título, el detalle, el sello ni el precio", () => {
    expect(
      camposBloqueados({ canjesRealizados: 1, codigosVigentes: 0 }),
    ).toEqual(FIJOS);
  });

  it("tampoco con un código pedido que todavía se puede usar", () => {
    // Nadie canjeó, pero alguien lo pidió hace un minuto y va camino al
    // mostrador con el título viejo en la pantalla.
    expect(
      camposBloqueados({ canjesRealizados: 0, codigosVigentes: 1 }),
    ).toEqual(FIJOS);
  });
});

describe("motivoDeBloqueo", () => {
  it("distingue lo definitivo de lo que se destraba solo", () => {
    expect(motivoDeBloqueo({ canjesRealizados: 0, codigosVigentes: 0 })).toBeNull();
    expect(motivoDeBloqueo({ canjesRealizados: 0, codigosVigentes: 2 })).toBe(
      "codigos-vigentes",
    );
  });

  it("con canjes, el motivo es el canje aunque además haya códigos", () => {
    expect(motivoDeBloqueo({ canjesRealizados: 3, codigosVigentes: 2 })).toBe(
      "canjes",
    );
  });
});

describe("puedeBorrarse", () => {
  it("sólo si no dejó rastro", () => {
    expect(puedeBorrarse({ canjesRealizados: 0, codigosEmitidos: 0 }).ok).toBe(
      true,
    );
  });

  it("con canjes hechos se finaliza, no se borra", () => {
    expect(puedeBorrarse({ canjesRealizados: 2, codigosEmitidos: 2 }).ok).toBe(
      false,
    );
  });

  it("con códigos pedidos y sin usar tampoco", () => {
    expect(puedeBorrarse({ canjesRealizados: 0, codigosEmitidos: 1 }).ok).toBe(
      false,
    );
  });
});
