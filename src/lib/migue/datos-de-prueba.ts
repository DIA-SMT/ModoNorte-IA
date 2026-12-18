import type { DatosPublicosMigue } from "./datos-publicos";

/** Locales y beneficios ficticios para las pruebas. */
export function datosDePrueba(): DatosPublicosMigue {
  return {
    locales: [
      { nombre: "Pizzería de Prueba", slug: "pizzeria-de-prueba", rubro: "Gastronomía", ubicacion: "Planta baja · Local 04", horarios: "Lunes a sábado de 9 a 21 h", esEjemplo: false },
      { nombre: "Fiambrería <Ficticia>", slug: "fiambreria-ficticia", rubro: "Almacén y fiambrería", ubicacion: "Planta baja · Local 12", horarios: null, esEjemplo: true },
    ],
    cupones: [
      { titulo: "Pizza de parado", sello: "2×1", local: "Pizzería de Prueba", slugLocal: "pizzeria-de-prueba", vence: "31 de diciembre", diasYHorarios: "Lunes a jueves", esEjemplo: false },
    ],
  };
}
