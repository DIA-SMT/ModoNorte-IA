import { describe, expect, it } from "vitest";

import {
  conSigno,
  correspondeBienvenida,
  diaEnTucuman,
  disponibleDesde,
  tucusDisponibles,
  MADURACION_DE_VISITA,
  formatearTucus,
  paseVigente,
  puedeAnularVisita,
  puedeSumarVisita,
  textoDelMovimiento,
  textoDeNoSumar,
  vencimientoDelPase,
  DURACION_DEL_PASE,
  PLAZO_DE_ANULACION_DE_VISITA,
  VISITAS_POR_DIA,
  type DatosParaSumar,
  type MotivoDeNoSumar,
} from "@/lib/tucus";

const AHORA = new Date("2026-12-14T15:00:00.000Z"); // 12 h en Tucumán

function datos(cambios: Partial<DatosParaSumar> = {}): DatosParaSumar {
  return {
    comerciante: { usuarioId: "comerciante" },
    comercio: { estado: "APROBADO", esEjemplo: false, visitasBloqueadas: false },
    vecino: { id: "vecina", rol: "VECINO", esDemo: false, congelado: false },
    pase: { expiraEn: new Date(AHORA.getTime() + 60_000) },
    yaSumadaHoy: false,
    visitasDeHoy: 0,
    ...cambios,
  };
}

function motivo(cambios: Partial<DatosParaSumar>): MotivoDeNoSumar | null {
  const veredicto = puedeSumarVisita(datos(cambios), AHORA);
  return veredicto.ok ? null : veredicto.motivo;
}

describe("el día de Tucumán", () => {
  it("una visita a las 22 h de Tucumán es de ese día, aunque en UTC ya sea el siguiente", () => {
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

describe("el pase («Mi QR»)", () => {
  it("dura diez minutos", () => {
    expect(vencimientoDelPase(AHORA).getTime() - AHORA.getTime()).toBe(DURACION_DEL_PASE);
    expect(DURACION_DEL_PASE).toBe(10 * 60 * 1000);
  });

  it("en el instante exacto del vencimiento ya no sirve", () => {
    expect(paseVigente({ expiraEn: new Date(AHORA.getTime() + 1) }, AHORA)).toBe(true);
    expect(paseVigente({ expiraEn: AHORA }, AHORA)).toBe(false);
  });
});

describe("la bienvenida", () => {
  it("le corresponde a vecinos y comerciantes, no al personal municipal", () => {
    expect(correspondeBienvenida("VECINO")).toBe(true);
    expect(correspondeBienvenida("COMERCIANTE")).toBe(true);
    expect(correspondeBienvenida("ADMIN")).toBe(false);
  });
});

describe("sumar una visita", () => {
  it("se puede en el caso común", () => {
    expect(puedeSumarVisita(datos(), AHORA)).toEqual({ ok: true });
  });

  it("no con el QR vencido", () => {
    expect(motivo({ pase: { expiraEn: AHORA } })).toBe("pase-vencido");
  });

  it("no en un local pendiente o suspendido", () => {
    expect(motivo({ comercio: { estado: "PENDIENTE", esEjemplo: false, visitasBloqueadas: false } })).toBe(
      "comercio-no-aprobado",
    );
    expect(motivo({ comercio: { estado: "RECHAZADO", esEjemplo: false, visitasBloqueadas: false } })).toBe(
      "comercio-no-aprobado",
    );
  });

  it("nadie se suma una visita a sí mismo", () => {
    expect(motivo({ vecino: { id: "comerciante", rol: "COMERCIANTE", esDemo: false, congelado: false } })).toBe(
      "propio",
    );
  });

  it("un comerciante sí suma como vecino en el local de otro", () => {
    expect(motivo({ vecino: { id: "otro", rol: "COMERCIANTE", esDemo: false, congelado: false } })).toBeNull();
  });

  it("una cuenta municipal no junta Tucus", () => {
    expect(motivo({ vecino: { id: "admin", rol: "ADMIN", esDemo: false, congelado: false } })).toBe("es-admin");
  });

  it("la demostración y lo real no se mezclan", () => {
    // Cuenta de demostración en un local real.
    expect(motivo({ vecino: { id: "demo", rol: "VECINO", esDemo: true, congelado: false } })).toBe(
      "no-corresponde",
    );
    // Cuenta real en un local de ejemplo.
    expect(motivo({ comercio: { estado: "APROBADO", esEjemplo: true, visitasBloqueadas: false } })).toBe(
      "no-corresponde",
    );
    // Demostración con demostración, sí.
    expect(
      motivo({
        vecino: { id: "demo", rol: "VECINO", esDemo: true, congelado: false },
        comercio: { estado: "APROBADO", esEjemplo: true, visitasBloqueadas: false },
      }),
    ).toBeNull();
  });

  it("no en un local con las visitas bloqueadas por la Municipalidad", () => {
    expect(
      motivo({ comercio: { estado: "APROBADO", esEjemplo: false, visitasBloqueadas: true } }),
    ).toBe("visitas-bloqueadas");
  });

  it("no a una cuenta con los Tucus congelados", () => {
    expect(
      motivo({ vecino: { id: "vecina", rol: "VECINO", esDemo: false, congelado: true } }),
    ).toBe("en-revision");
  });

  it("una sola por local y por día", () => {
    expect(motivo({ yaSumadaHoy: true })).toBe("ya-sumada");
  });

  it(`hasta ${VISITAS_POR_DIA} locales por día`, () => {
    expect(motivo({ visitasDeHoy: VISITAS_POR_DIA - 1 })).toBeNull();
    expect(motivo({ visitasDeHoy: VISITAS_POR_DIA })).toBe("tope-diario");
  });

  it("lo del QR y el local se dice antes que lo del vecino", () => {
    expect(
      motivo({ pase: { expiraEn: AHORA }, yaSumadaHoy: true, visitasDeHoy: 99 }),
    ).toBe("pase-vencido");
  });

  it("cada motivo tiene su texto", () => {
    const motivos: MotivoDeNoSumar[] = [
      "pase-vencido",
      "propio",
      "comercio-no-aprobado",
      "visitas-bloqueadas",
      "es-admin",
      "en-revision",
      "no-corresponde",
      "ya-sumada",
      "tope-diario",
    ];
    for (const cada of motivos) {
      const { titulo, texto } = textoDeNoSumar(cada);
      expect(titulo.length).toBeGreaterThan(0);
      expect(texto.length).toBeGreaterThan(0);
    }
  });
});

describe("anular una visita", () => {
  const creadoEn = new Date(AHORA.getTime() - 60_000);

  it("se puede dentro de las 24 horas", () => {
    expect(puedeAnularVisita({ creadoEn, anuladaEn: null }, AHORA)).toEqual({ ok: true });
    expect(
      puedeAnularVisita(
        { creadoEn: new Date(AHORA.getTime() - PLAZO_DE_ANULACION_DE_VISITA), anuladaEn: null },
        AHORA,
      ),
    ).toEqual({ ok: true });
  });

  it("no pasadas las 24 horas", () => {
    expect(
      puedeAnularVisita(
        { creadoEn: new Date(AHORA.getTime() - PLAZO_DE_ANULACION_DE_VISITA - 1), anuladaEn: null },
        AHORA,
      ),
    ).toEqual({ ok: false, motivo: "fuera-de-plazo" });
  });

  it("no dos veces", () => {
    expect(puedeAnularVisita({ creadoEn, anuladaEn: AHORA }, AHORA)).toEqual({
      ok: false,
      motivo: "ya-anulada",
    });
  });
});

describe("cómo se dice", () => {
  it("singular y plural, con separador de miles", () => {
    expect(formatearTucus(1)).toBe("1 Tucu");
    expect(formatearTucus(10)).toBe("10 Tucus");
    expect(formatearTucus(0)).toBe("0 Tucus");
    expect(formatearTucus(1250)).toBe("1.250 Tucus");
  });

  it("los renglones llevan su signo", () => {
    expect(conSigno(10)).toBe("+10");
    expect(conSigno(-10)).toBe("−10");
    expect(conSigno(0)).toBe("0");
  });

  it("cada motivo de la libreta se lee como frase", () => {
    expect(textoDelMovimiento("BIENVENIDA", null)).toBe("Bienvenida a MODO NORTE+");
    expect(textoDelMovimiento("VISITA", "La Esquina")).toBe("Visita a La Esquina");
    expect(textoDelMovimiento("VISITA", null)).toBe("Visita a un local");
    expect(textoDelMovimiento("ANULACION_DE_VISITA", "La Esquina")).toBe(
      "La Esquina anuló una visita",
    );
  });
});

describe("la maduración de los Tucus", () => {
  const HORA = 60 * 60 * 1000;

  it("los de una visita se pueden gastar a las 48 horas", () => {
    expect(MADURACION_DE_VISITA).toBe(48 * HORA);
    expect(disponibleDesde("VISITA", AHORA).getTime()).toBe(AHORA.getTime() + 48 * HORA);
  });

  it("la bienvenida, en el acto", () => {
    expect(disponibleDesde("BIENVENIDA", AHORA)).toEqual(AHORA);
  });

  it("deshacer una visita que todavía no maduró hereda su fecha", () => {
    const visita = { disponibleDesde: new Date(AHORA.getTime() + 10 * HORA) };
    expect(disponibleDesde("ANULACION_DE_VISITA", AHORA, visita)).toEqual(
      visita.disponibleDesde,
    );
    expect(disponibleDesde("REVERSION_MUNICIPAL", AHORA, visita)).toEqual(
      visita.disponibleDesde,
    );
  });

  it("deshacer una visita ya madura descuenta en el acto", () => {
    const visita = { disponibleDesde: new Date(AHORA.getTime() - HORA) };
    expect(disponibleDesde("REVERSION_MUNICIPAL", AHORA, visita)).toEqual(AHORA);
  });

  it("disponible es lo maduro, y una visita anulada a tiempo no resta", () => {
    const bienvenida = { cantidad: 100, disponibleDesde: AHORA };
    const visita = { cantidad: 10, disponibleDesde: new Date(AHORA.getTime() + 48 * HORA) };
    const anulacion = { cantidad: -10, disponibleDesde: visita.disponibleDesde };

    expect(tucusDisponibles([bienvenida, visita], AHORA)).toBe(100);
    expect(tucusDisponibles([bienvenida, visita, anulacion], AHORA)).toBe(100);
    expect(
      tucusDisponibles([bienvenida, visita], new Date(AHORA.getTime() + 48 * HORA)),
    ).toBe(110);
  });
});
