import { describe, expect, it } from "vitest";

import {
  cargaEnCaja,
  conSigno,
  diaEnTucuman,
  enCaja,
  faltaParaUnTucu,
  formatearPesos,
  formatearTucus,
  leerImporte,
  leerNumeroDeTicket,
  puedeAnularCarga,
  puedeCargar,
  textoDeNoCargar,
  textoDeRegla,
  textoDeVisita,
  textoDelMovimiento,
  tucusPorCompra,
  validarImporte,
  validarRegla,
  DURACION_EN_CAJA,
  PLAZO_DE_ANULACION_DE_CARGA,
  REGLA_INICIAL,
  type DatosParaCargar,
  type MotivoDeNoCargar,
  type ReglaDelLocal,
} from "@/lib/tucus";

const AHORA = new Date("2026-12-14T15:00:00.000Z"); // 12 h en Tucumán

const MIL: ReglaDelLocal = { centavosPorTucu: 100_000, tucusPorVisita: 10 };

describe("el día de Tucumán", () => {
  it("una carga a las 22 h de Tucumán es de ese día, aunque en UTC ya sea el siguiente", () => {
    const noche = new Date("2026-12-15T01:00:00.000Z"); // 22 h del 14 en Tucumán
    expect(diaEnTucuman(noche).toISOString()).toBe("2026-12-14T00:00:00.000Z");
  });

  it("a medianoche de Tucumán empieza el día siguiente", () => {
    expect(diaEnTucuman(new Date("2026-12-15T02:59:59.999Z")).toISOString()).toBe(
      "2026-12-14T00:00:00.000Z",
    );
    expect(diaEnTucuman(new Date("2026-12-15T03:00:00.000Z")).toISOString()).toBe(
      "2026-12-15T00:00:00.000Z",
    );
  });

  it("cruza bien el fin de año", () => {
    expect(diaEnTucuman(new Date("2027-01-01T02:00:00.000Z")).toISOString()).toBe(
      "2026-12-31T00:00:00.000Z",
    );
  });
});

describe("la regla del local", () => {
  it("la inicial es 1 Tucu cada $1.000 y 10 por visita, y es válida", () => {
    expect(REGLA_INICIAL).toEqual(MIL);
    expect(validarRegla(REGLA_INICIAL)).toBeNull();
  });

  it("acepta los extremos y rechaza lo que se pasa", () => {
    expect(validarRegla({ centavosPorTucu: 100, tucusPorVisita: 0 })).toBeNull();
    expect(validarRegla({ centavosPorTucu: 10_000_000, tucusPorVisita: 50 })).toBeNull();
    expect(validarRegla({ centavosPorTucu: 99, tucusPorVisita: 10 })).toBe("pesos-fuera-de-rango");
    expect(validarRegla({ centavosPorTucu: 10_000_001, tucusPorVisita: 10 })).toBe(
      "pesos-fuera-de-rango",
    );
    expect(validarRegla({ centavosPorTucu: 100_000, tucusPorVisita: 51 })).toBe(
      "visita-fuera-de-rango",
    );
    expect(validarRegla({ centavosPorTucu: 100_000, tucusPorVisita: -1 })).toBe(
      "visita-fuera-de-rango",
    );
  });

  it("rechaza lo que no es un entero", () => {
    expect(validarRegla({ centavosPorTucu: Number.NaN, tucusPorVisita: 10 })).toBe("pesos-invalido");
    expect(validarRegla({ centavosPorTucu: 1000.5, tucusPorVisita: 10 })).toBe("pesos-invalido");
    expect(validarRegla({ centavosPorTucu: 100_000, tucusPorVisita: 1.5 })).toBe("visita-invalida");
  });
});

describe("el importe", () => {
  it("se lee como se escribe en Argentina, en centavos", () => {
    expect(leerImporte("12500")).toBe(1_250_000);
    expect(leerImporte("12.500")).toBe(1_250_000);
    expect(leerImporte("$ 12.500")).toBe(1_250_000);
    expect(leerImporte("12.500,50")).toBe(1_250_050);
    expect(leerImporte("12500,5")).toBe(1_250_050);
    expect(leerImporte("0")).toBe(0);
  });

  it("no entiende signos, letras ni puntos mal puestos", () => {
    for (const valor of ["-100", "12,500.00", "12.50", "1e5", "abc", "", "12,505", 12500, null]) {
      expect(leerImporte(valor)).toBeNull();
    }
  });

  it("los Tucus son la parte entera de importe ÷ costo, con enteros", () => {
    expect(tucusPorCompra(1_250_000, MIL)).toBe(12);
    expect(tucusPorCompra(99_999, MIL)).toBe(0);
    expect(tucusPorCompra(100_000, MIL)).toBe(1);
    // El caso de la especificación: $12.500 con 1 cada $500 da 25.
    expect(tucusPorCompra(1_250_000, { centavosPorTucu: 50_000, tucusPorVisita: 0 })).toBe(25);
    expect(tucusPorCompra(0, MIL)).toBe(0);
  });

  it("dice cuánto falta para el primer Tucu", () => {
    expect(faltaParaUnTucu(60_000, MIL)).toBe(40_000);
    expect(faltaParaUnTucu(200_000, MIL)).toBe(0);
  });

  it("valida antes de cargar", () => {
    expect(validarImporte(1_250_000, MIL)).toBeNull();
    expect(validarImporte(null, MIL)).toBe("invalido");
    expect(validarImporte(0, MIL)).toBe("cero");
    expect(validarImporte(500_000_001, MIL)).toBe("excesivo");
    expect(validarImporte(50_000, MIL)).toBe("no-alcanza");
  });

  it("el ticket es opcional, en mayúsculas y sin símbolos raros", () => {
    expect(leerNumeroDeTicket("")).toBeNull();
    expect(leerNumeroDeTicket(undefined)).toBeNull();
    expect(leerNumeroDeTicket(" a-0012 ")).toBe("A-0012");
    expect(leerNumeroDeTicket("12 34")).toBe("invalido");
    expect(leerNumeroDeTicket("-12")).toBe("invalido");
    expect(leerNumeroDeTicket("x".repeat(31))).toBe("invalido");
  });
});

describe("en caja", () => {
  it("dura 15 minutos desde el escaneo", () => {
    const llegada = new Date(AHORA.getTime() - DURACION_EN_CAJA);
    expect(enCaja({ llegadaEn: llegada, atendidaEn: null }, AHORA)).toBe(true);
    expect(enCaja({ llegadaEn: new Date(llegada.getTime() - 1), atendidaEn: null }, AHORA)).toBe(
      false,
    );
  });

  it("una vez atendido, ya no está", () => {
    expect(enCaja({ llegadaEn: AHORA, atendidaEn: AHORA }, AHORA)).toBe(false);
    expect(enCaja(null, AHORA)).toBe(false);
  });
});

function datos(cambios: Partial<DatosParaCargar> = {}): DatosParaCargar {
  return {
    vendedor: { usuarioId: "vendedor" },
    comercio: { estado: "APROBADO", esEjemplo: false, cargasBloqueadas: false },
    cliente: { id: "clienta", rol: "VECINO", esFicticia: false, congelado: false },
    presencia: { llegadaEn: new Date(AHORA.getTime() - 60_000), atendidaEn: null },
    ...cambios,
  };
}

function motivo(
  cambios: Partial<DatosParaCargar>,
  visita?: { tucusPorVisita: number; yaSumadaHoy: boolean },
): MotivoDeNoCargar | null {
  const veredicto = puedeCargar(datos(cambios), AHORA, visita);
  return veredicto.ok ? null : veredicto.motivo;
}

describe("cargar Tucus", () => {
  it("a quien está en caja, en un local aprobado, se le puede cargar", () => {
    expect(motivo({})).toBeNull();
    expect(motivo({}, { tucusPorVisita: 10, yaSumadaHoy: false })).toBeNull();
  });

  it("no, si el local no está aprobado o la Municipalidad pausó sus cargas", () => {
    expect(motivo({ comercio: { estado: "PENDIENTE", esEjemplo: false, cargasBloqueadas: false } })).toBe(
      "comercio-no-aprobado",
    );
    expect(motivo({ comercio: { estado: "APROBADO", esEjemplo: false, cargasBloqueadas: true } })).toBe(
      "cargas-bloqueadas",
    );
  });

  it("no al propio vendedor ni a una cuenta municipal", () => {
    expect(motivo({ cliente: { id: "vendedor", rol: "COMERCIANTE", esFicticia: false, congelado: false } })).toBe(
      "propio",
    );
    expect(motivo({ cliente: { id: "x", rol: "ADMIN", esFicticia: false, congelado: false } })).toBe("es-admin");
  });

  it("la demostración y lo real no se mezclan", () => {
    expect(motivo({ cliente: { id: "x", rol: "VECINO", esFicticia: true, congelado: false } })).toBe(
      "no-corresponde",
    );
    expect(motivo({ comercio: { estado: "APROBADO", esEjemplo: true, cargasBloqueadas: false } })).toBe(
      "no-corresponde",
    );
  });

  it("no a quien no escaneó, se le pasó el tiempo o ya fue atendido", () => {
    expect(motivo({ presencia: null })).toBe("no-esta-en-caja");
    expect(
      motivo({ presencia: { llegadaEn: new Date(AHORA.getTime() - DURACION_EN_CAJA - 1), atendidaEn: null } }),
    ).toBe("no-esta-en-caja");
    expect(motivo({ presencia: { llegadaEn: AHORA, atendidaEn: AHORA } })).toBe("no-esta-en-caja");
  });

  it("no a una cuenta congelada", () => {
    expect(motivo({ cliente: { id: "x", rol: "VECINO", esFicticia: false, congelado: true } })).toBe(
      "en-revision",
    );
  });

  it("la visita, sólo si el local da Tucus por visita y no la sumó hoy", () => {
    expect(motivo({}, { tucusPorVisita: 0, yaSumadaHoy: false })).toBe("visitas-apagadas");
    expect(motivo({}, { tucusPorVisita: 10, yaSumadaHoy: true })).toBe("ya-sumada");
  });

  it("cada motivo tiene su texto", () => {
    const motivos: MotivoDeNoCargar[] = [
      "comercio-no-aprobado",
      "cargas-bloqueadas",
      "no-esta-en-caja",
      "propio",
      "es-admin",
      "en-revision",
      "no-corresponde",
      "visitas-apagadas",
      "ya-sumada",
    ];
    for (const m of motivos) {
      const { titulo, texto } = textoDeNoCargar(m);
      expect(titulo.length).toBeGreaterThan(0);
      expect(texto.length).toBeGreaterThan(0);
    }
  });
});

describe("anular una carga", () => {
  it("dentro de las 24 horas, sí", () => {
    const creadoEn = new Date(AHORA.getTime() - PLAZO_DE_ANULACION_DE_CARGA);
    expect(puedeAnularCarga({ creadoEn, anuladaEn: null }, AHORA)).toEqual({ ok: true });
  });

  it("después, o si ya estaba anulada, no", () => {
    const vieja = new Date(AHORA.getTime() - PLAZO_DE_ANULACION_DE_CARGA - 1);
    expect(puedeAnularCarga({ creadoEn: vieja, anuladaEn: null }, AHORA)).toEqual({
      ok: false,
      motivo: "fuera-de-plazo",
    });
    expect(puedeAnularCarga({ creadoEn: AHORA, anuladaEn: AHORA }, AHORA)).toEqual({
      ok: false,
      motivo: "ya-anulada",
    });
  });
});

describe("cómo se dice", () => {
  it("los Tucus, con singular y miles", () => {
    expect(formatearTucus(1)).toBe("1 Tucu");
    expect(formatearTucus(-1)).toBe("-1 Tucu");
    expect(formatearTucus(1250)).toBe("1.250 Tucus");
    expect(conSigno(10)).toBe("+10");
    expect(conSigno(-10)).toBe("−10");
    expect(conSigno(0)).toBe("0");
  });

  it("los pesos y la regla", () => {
    expect(formatearPesos(1_250_000)).toBe("$12.500");
    expect(formatearPesos(1_250_050)).toBe("$12.500,5");
    expect(textoDeRegla(MIL)).toBe("1 Tucu cada $1.000");
    expect(textoDeVisita(MIL)).toBe("10 Tucus por visita");
    expect(textoDeVisita({ ...MIL, tucusPorVisita: 0 })).toBe("No da Tucus por visita");
  });

  it("cada movimiento, para el cliente", () => {
    expect(textoDelMovimiento("COMPRA", "Café del Patio", 1_250_000)).toBe("Compra de $12.500");
    expect(textoDelMovimiento("VISITA", "Café del Patio")).toBe("Visita al local");
    expect(textoDelMovimiento("ANULACION_DE_COMPRA", "Café del Patio", 1_250_000)).toBe(
      "Café del Patio anuló una compra de $12.500",
    );
    expect(textoDelMovimiento("REVERSION_MUNICIPAL", null)).toBe("La Municipalidad revirtió una carga");
  });
});

describe("cargaEnCaja", () => {
  const compra = { numero: 7, cantidad: 12, motivo: "COMPRA", saldoEnLocal: 42, importeCentavos: 1_250_000 } as const;
  const visita = { numero: 8, cantidad: 10, motivo: "VISITA", saldoEnLocal: 52, importeCentavos: null } as const;

  it("sin cargas, no hay nada que anunciar", () => {
    expect(cargaEnCaja([])).toBeNull();
  });

  it("suma la compra y la visita del mismo escaneo", () => {
    expect(cargaEnCaja([visita, compra])).toEqual({
      numero: 8,
      tucus: 22,
      compra: { tucus: 12, importeCentavos: 1_250_000 },
      visita: { tucus: 10 },
      saldoEnLocal: 52,
    });
  });

  it("sólo la visita", () => {
    expect(cargaEnCaja([{ ...visita, numero: 3, saldoEnLocal: 10 }])).toEqual({
      numero: 3,
      tucus: 10,
      compra: null,
      visita: { tucus: 10 },
      saldoEnLocal: 10,
    });
  });

  it("no cuenta lo que no es una carga de la caja", () => {
    const anulacion = { numero: 9, cantidad: -12, motivo: "ANULACION_DE_COMPRA", saldoEnLocal: 40, importeCentavos: null } as const;
    expect(cargaEnCaja([compra, anulacion])).toMatchObject({ numero: 7, tucus: 12, saldoEnLocal: 42 });
  });
});
