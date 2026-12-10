import { describe, expect, it } from "vitest";

import {
  cuposRestantes,
  cuposSiSonPocos,
  estaALaVista,
  estadoPublicoDelCupon,
  POCOS_CUPOS,
  type CuponParaEstado,
} from "@/lib/cupones";

/**
 * La regla de «a la vista» decide qué ve un vecino y, desde la fase D, si se
 * le emite un código. Un error acá no rompe nada a la vista: muestra un cupón
 * vencido o esconde uno vigente. Por eso se prueban los bordes.
 */

const AHORA = new Date("2026-12-10T15:00:00.000Z");

function cupon(cambios: Partial<CuponParaEstado> = {}): CuponParaEstado {
  return {
    estado: "PUBLICADO",
    pausadoPorAdmin: false,
    vigenteDesde: new Date("2026-12-01T03:00:00.000Z"),
    vigenteHasta: new Date("2027-01-01T02:59:59.000Z"),
    cupoTotal: null,
    canjesRealizados: 0,
    ...cambios,
  };
}

describe("cuposRestantes", () => {
  it("sin tope no hay número que dar", () => {
    expect(cuposRestantes({ cupoTotal: null, canjesRealizados: 40 })).toBeNull();
  });

  it("resta los canjes hechos", () => {
    expect(cuposRestantes({ cupoTotal: 50, canjesRealizados: 12 })).toBe(38);
    expect(cuposRestantes({ cupoTotal: 50, canjesRealizados: 50 })).toBe(0);
  });

  it("nunca da negativo, aunque el contador se haya pasado", () => {
    expect(cuposRestantes({ cupoTotal: 5, canjesRealizados: 7 })).toBe(0);
  });
});

describe("cuposSiSonPocos", () => {
  it("avisa sólo cuando quedan pocos", () => {
    expect(cuposSiSonPocos({ cupoTotal: 100, canjesRealizados: 97 })).toBe(3);
    expect(
      cuposSiSonPocos({ cupoTotal: 100, canjesRealizados: 100 - POCOS_CUPOS }),
    ).toBe(POCOS_CUPOS);
  });

  it("calla cuando quedan muchos o no hay tope", () => {
    expect(cuposSiSonPocos({ cupoTotal: 100, canjesRealizados: 3 })).toBeNull();
    expect(cuposSiSonPocos({ cupoTotal: null, canjesRealizados: 3 })).toBeNull();
  });
});

describe("estadoPublicoDelCupon", () => {
  it("publicado, en fecha y con cupo: vigente", () => {
    expect(estadoPublicoDelCupon(cupon(), AHORA)).toBe("vigente");
    expect(estaALaVista(cupon(), AHORA)).toBe(true);
  });

  it("borrador y finalizado no existen para el público", () => {
    expect(estadoPublicoDelCupon(cupon({ estado: "BORRADOR" }), AHORA)).toBe(
      "no-publicado",
    );
    expect(estadoPublicoDelCupon(cupon({ estado: "FINALIZADO" }), AHORA)).toBe(
      "no-publicado",
    );
  });

  it("pausado por el comerciante o por la Municipalidad: pausado", () => {
    expect(estadoPublicoDelCupon(cupon({ estado: "PAUSADO" }), AHORA)).toBe(
      "pausado",
    );
    // La pausa municipal vale aunque la columna `estado` siga en PUBLICADO.
    expect(
      estadoPublicoDelCupon(cupon({ pausadoPorAdmin: true }), AHORA),
    ).toBe("pausado");
  });

  it("antes de la vigencia: todavía no", () => {
    const futuro = cupon({ vigenteDesde: new Date("2026-12-11T03:00:00.000Z") });
    expect(estadoPublicoDelCupon(futuro, AHORA)).toBe("todavia-no");
  });

  it("después de la vigencia: vencido", () => {
    const viejo = cupon({ vigenteHasta: new Date("2026-12-10T14:59:59.999Z") });
    expect(estadoPublicoDelCupon(viejo, AHORA)).toBe("vencido");
  });

  it("los dos bordes de la vigencia están incluidos, como en el filtro de SQL", () => {
    expect(estadoPublicoDelCupon(cupon({ vigenteDesde: AHORA }), AHORA)).toBe(
      "vigente",
    );
    expect(estadoPublicoDelCupon(cupon({ vigenteHasta: AHORA }), AHORA)).toBe(
      "vigente",
    );
  });

  it("con el cupo alcanzado: agotado", () => {
    expect(
      estadoPublicoDelCupon(cupon({ cupoTotal: 20, canjesRealizados: 20 }), AHORA),
    ).toBe("agotado");
    expect(
      estadoPublicoDelCupon(cupon({ cupoTotal: 20, canjesRealizados: 23 }), AHORA),
    ).toBe("agotado");
    expect(
      estadoPublicoDelCupon(cupon({ cupoTotal: 20, canjesRealizados: 19 }), AHORA),
    ).toBe("vigente");
  });

  it("un cupo de cero no admite ningún canje", () => {
    expect(estadoPublicoDelCupon(cupon({ cupoTotal: 0 }), AHORA)).toBe("agotado");
  });

  it("cuando se cumplen dos, gana lo que decidió una persona", () => {
    const pausadoYVencido = cupon({
      estado: "PAUSADO",
      vigenteHasta: new Date("2026-01-01T00:00:00.000Z"),
    });
    expect(estadoPublicoDelCupon(pausadoYVencido, AHORA)).toBe("pausado");

    const vencidoYAgotado = cupon({
      vigenteHasta: new Date("2026-01-01T00:00:00.000Z"),
      cupoTotal: 1,
      canjesRealizados: 1,
    });
    expect(estadoPublicoDelCupon(vencidoYAgotado, AHORA)).toBe("vencido");
  });

  it("el cupón de un comercio sin aprobar no se muestra, esté como esté", () => {
    for (const estado of ["PENDIENTE", "RECHAZADO"] as const) {
      expect(
        estadoPublicoDelCupon(cupon({ estadoDelComercio: estado }), AHORA),
        estado,
      ).toBe("no-publicado");
    }
    expect(
      estadoPublicoDelCupon(cupon({ estadoDelComercio: "APROBADO" }), AHORA),
    ).toBe("vigente");
  });
});
