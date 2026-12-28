import { describe, expect, it } from "vitest";

import {
  armarMapaDeHorarios,
  armarSaldos,
  armarSerie,
  leerPeriodo,
  marcasConSigno,
  marcasDelEje,
  nivelDeCalor,
  origenDelTablero,
  rangoDelTablero,
  textoDeEspera,
  textosDelPeriodo,
  totalDe,
  variacion,
} from "./tablero";

describe("el período", () => {
  it("acepta los tres períodos y ante cualquier otra cosa usa 30 días", () => {
    expect(leerPeriodo("7")).toBe(7);
    expect(leerPeriodo("84")).toBe(84);
    for (const malo of [undefined, "", "90", "7 ", "-7", "1e1"]) {
      expect(leerPeriodo(malo)).toBe(30);
    }
  });

  it("se nombra en masculino los días y en femenino las semanas", () => {
    expect(textosDelPeriodo(7)).toEqual({ ultimos: "los últimos 7 días", anteriores: "los 7 días anteriores" });
    expect(textosDelPeriodo(84)).toEqual({
      ultimos: "las últimas 12 semanas",
      anteriores: "las 12 semanas anteriores",
    });
  });

  it("cuenta hoy y arranca a la medianoche de Tucumán", () => {
    const rango = rangoDelTablero(new Date("2026-12-28T13:00:00Z"), 7);
    expect([rango.primerDia, rango.ultimoDia]).toEqual(["2026-12-22", "2026-12-28"]);
    expect(rango.desde.toISOString()).toBe("2026-12-22T03:00:00.000Z");
  });

  it("a la noche sigue siendo hoy, aunque en UTC ya sea mañana", () => {
    const rango = rangoDelTablero(new Date("2026-12-29T01:30:00Z"), 7);
    expect(rango.ultimoDia).toBe("2026-12-28");
  });

  it("compara contra el período anterior cortado a la misma hora", () => {
    const { anterior } = rangoDelTablero(new Date("2026-12-28T13:00:00Z"), 7);
    expect(anterior.desde.toISOString()).toBe("2026-12-15T03:00:00.000Z");
    expect(anterior.hasta.toISOString()).toBe("2026-12-21T13:00:00.000Z");
  });
});

describe("de qué locales salen los números", () => {
  it("de los reales apenas hay uno, salvo que se pidan los de ejemplo", () => {
    expect(origenDelTablero({ pedido: undefined, hayReales: true, esDemo: false })).toBe("reales");
    expect(origenDelTablero({ pedido: "ejemplo", hayReales: true, esDemo: false })).toBe("ejemplo");
    expect(origenDelTablero({ pedido: "reales", hayReales: false, esDemo: false })).toBe("ejemplo");
  });

  it("el administrador de demostración nunca ve los reales", () => {
    expect(origenDelTablero({ pedido: "reales", hayReales: true, esDemo: true })).toBe("ejemplo");
  });
});

describe("la variación", () => {
  it("va en porcentaje cuando hay con qué comparar", () => {
    expect(variacion(120, 100)).toEqual({ sentido: "sube", texto: "+20 %" });
    expect(variacion(75, 100)).toEqual({ sentido: "baja", texto: "−25 %" });
    expect(variacion(1001, 1000)).toEqual({ sentido: "igual", texto: "Casi igual" });
  });

  it("con pocos casos dice la diferencia, y sin casos previos no dice nada", () => {
    expect(variacion(3, 1)).toEqual({ sentido: "sube", texto: "+2" });
    expect(variacion(4, 4)).toEqual({ sentido: "igual", texto: "Igual" });
    expect(variacion(5, 0)).toBeNull();
  });
});

describe("la serie", () => {
  it("pone una columna por día, también los días en cero", () => {
    const serie = armarSerie(
      [
        { dia: "2026-12-22", tipo: "compra", cantidad: 2 },
        { dia: "2026-12-28", tipo: "canje", cantidad: 1 },
        { dia: "2026-12-28", tipo: "compra", cantidad: 3 },
        { dia: "2026-12-29", tipo: "compra", cantidad: 99 },
        { dia: "2026-12-21", tipo: "compra", cantidad: 99 },
      ],
      { dias: 7, primerDia: "2026-12-22" },
    );
    expect(serie.map(({ cuenta }) => totalDe(cuenta))).toEqual([2, 0, 0, 0, 0, 0, 4]);
    expect(serie[6]?.nombre).toContain("lunes");
  });

  it("en doce semanas agrupa de a siete días, cruzando el año", () => {
    const serie = armarSerie(
      [
        { dia: "2026-12-31", tipo: "visita", cantidad: 1 },
        { dia: "2027-01-01", tipo: "visita", cantidad: 1 },
      ],
      { dias: 84, primerDia: "2026-12-30" },
    );
    expect(serie).toHaveLength(12);
    expect(serie[0]?.cuenta.visita).toBe(2);
  });
});

it("la serie lleva los Tucus del mismo día", () => {
  const serie = armarSerie([], { dias: 7, primerDia: "2026-12-22" }, [
    { dia: "2026-12-23", rubro: "compras", cantidad: 12 },
    { dia: "2026-12-23", rubro: "usados", cantidad: 5 },
    { dia: "2026-12-29", rubro: "visitas", cantidad: 99 },
  ]);
  expect(serie[1]?.tucus).toEqual({ compras: 12, visitas: 0, usados: 5 });
  expect(serie.reduce((suma, { tucus }) => suma + tucus.visitas, 0)).toBe(0);
});

describe("los saldos", () => {
  const rango = { dias: 7, primerDia: "2026-12-22" } as const;

  it("terminan en lo que hay ahora y se arman para atrás", () => {
    expect(
      armarSaldos(
        [
          { dia: "2026-12-23", cantidad: 10 },
          { dia: "2026-12-28", cantidad: -4 },
        ],
        rango,
        100,
      ),
    ).toEqual([94, 104, 104, 104, 104, 104, 100]);
  });

  it("un movimiento de fuera del período no los corre", () => {
    expect(
      armarSaldos([{ dia: "2026-12-21", cantidad: 50 }], rango, 8),
    ).toEqual([8, 8, 8, 8, 8, 8, 8]);
  });
});

describe("el eje", () => {
  it("cuando baja del cero usa el mismo paso para los dos lados", () => {
    expect(marcasConSigno(90, 30)).toEqual([-50, 0, 50, 100]);
    expect(marcasConSigno(4, 0)).toEqual([0, 1, 2, 3, 4]);
    expect(marcasConSigno(0, 0)).toEqual([0, 1]);
    expect(marcasConSigno(0, 20)).toContain(-20);
  });

  it("usa números enteros y redondos que alcanzan al máximo", () => {
    expect(marcasDelEje(0)).toEqual([0, 1]);
    expect(marcasDelEje(3)).toEqual([0, 1, 2, 3]);
    expect(marcasDelEje(17)).toEqual([0, 5, 10, 15, 20]);
    for (const maximo of [1, 7, 23, 99, 101, 4321]) {
      const marcas = marcasDelEje(maximo);
      expect(marcas.at(-1)).toBeGreaterThanOrEqual(maximo);
      expect(marcas.length).toBeLessThanOrEqual(6);
      expect(marcas.every(Number.isInteger)).toBe(true);
    }
  });
});

describe("el mapa de horarios", () => {
  it("junta de a dos horas y ubica el pico", () => {
    const mapa = armarMapaDeHorarios([
      { dia: 6, hora: 10, cantidad: 3 },
      { dia: 6, hora: 11, cantidad: 2 },
      { dia: 1, hora: 9, cantidad: 1 },
    ]);
    expect(mapa.franjas).toEqual([8, 10, 12, 14, 16, 18]);
    expect(mapa.filas[5]?.[1]).toBe(5);
    expect(mapa.pico).toEqual({ dia: 5, franja: 10 });
  });

  it("se estira si hubo movimiento fuera del horario habitual", () => {
    const mapa = armarMapaDeHorarios([
      { dia: 7, hora: 23, cantidad: 1 },
      { dia: 1, hora: 5, cantidad: 1 },
    ]);
    expect(mapa.franjas[0]).toBe(4);
    expect(mapa.franjas.at(-1)).toBe(22);
    expect(mapa.filas.flat().reduce((a, b) => a + b, 0)).toBe(2);
    expect(mapa.pico).toBeNull();
  });

  it("sin movimiento no marca nada", () => {
    expect(armarMapaDeHorarios([])).toMatchObject({ maximo: 0, pico: null });
    expect([0, 1, 5, 10].map((v) => nivelDeCalor(v, 10))).toEqual([0, 1, 2, 4]);
  });
});

it("la espera se dice en horas o en días", () => {
  expect([0.2, 3.4, 47, 72].map(textoDeEspera)).toEqual(["menos de 1 h", "3 h", "47 h", "3 días"]);
});
