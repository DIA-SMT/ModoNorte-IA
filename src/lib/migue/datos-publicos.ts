/**
 * Lo único que sabe Migue en el sitio, sin sesión (estándar DIA, 05-migue §4):
 * lo que ya publican las páginas del Mercado y de MODO NORTE+, y los locales y
 * beneficios a la vista. Nada que no se vea entrando al sitio.
 *
 * Los textos fijos se sacaron de las páginas tal como están (la portada,
 * /beneficios, /negocios e /ingresar): si una página cambia, se cambia acá en
 * el mismo cambio. Lo que el sitio no dice —los horarios del Mercado, por
 * ejemplo— no está, y Migue contesta que no lo tiene.
 *
 * Pura: recibe los locales y los cupones ya leídos (src/lib/migue/servidor.ts
 * los lee de la base). Se prueba sin base.
 */

/** Las páginas del sitio que Migue puede ofrecer como botón. */
export const PAGINAS_PARA_MIGUE = [
  { ruta: "/", nombre: "Inicio", para: "la historia del Mercado, el nuevo edificio, MODO NORTE+ y los Tucus" },
  { ruta: "/beneficios", nombre: "Beneficios", para: "los cupones y promociones de los locales" },
  { ruta: "/locales", nombre: "Locales", para: "el directorio de locales del Mercado" },
  { ruta: "/negocios/postular", nombre: "Postular mi local", para: "el formulario para sumar un local" },
  { ruta: "/negocios", nombre: "Negocios", para: "cómo un comercio se suma a MODO NORTE+" },
  { ruta: "/datos", nombre: "Datos", para: "el tablero de indicadores agregados del programa" },
  { ruta: "/ingresar", nombre: "Ingresar", para: "entrar con una cuenta" },
  { ruta: "/mis-tucus", nombre: "Mis Tucus", para: "la billetera de Tucus del vecino (pide ingresar)" },
] as const;

export type RutaPublica = (typeof PAGINAS_PARA_MIGUE)[number]["ruta"];

/** Lo que dicen las páginas del sitio, en fichas cortas. También las usa el buscador sin modelo. */
export const FICHAS_DEL_SITIO: ReadonlyArray<{ tema: string; texto: string; enlace?: RutaPublica }> = [
  {
    tema: "El Mercado del Norte",
    texto:
      "Está en la esquina de Mendoza y Maipú, en San Miguel de Tucumán. Es Patrimonio Histórico de la Provincia de Tucumán (Ley 7.535, de 2005) y Patrimonio de la Ciudad desde 1991. El edificio actual abrió en diciembre de 1939 como Mercado Frigorífico Central. Se clausuró en marzo de 2021 por un desprendimiento en la esquina, la obra empezó en 2022 y el 10 de diciembre de 2026 volvió a abrir sus puertas.",
    enlace: "/",
  },
  {
    tema: "Historia",
    texto:
      "Hacia 1860 fue el Mercado del Algarrobo, una parada de carretas. Hacia 1880 nace el Mercado del Norte con su nombre. A comienzos del 1900 una remodelación le da un aire de castillo, con almenas. En 1938 se demuele el edificio viejo y en diciembre de 1939 abre el que conocemos, con accesos art déco y el reloj en la esquina. En 1979 abre la Pizzería Polo, la de la pizza de parado. En 2023 un relojero tucumano, Alejandro Sfeir, reconstruye el reloj de la esquina.",
    enlace: "/",
  },
  {
    tema: "El nuevo mercado",
    texto:
      "Tiene 63 locales comerciales en dos niveles, 14 islas (siete por planta), un patio de comidas en la planta alta bajo una lucarna de más de 1.000 m², 4 escaleras mecánicas más ascensores, 200 m² de espacio cultural municipal para muestras y actividades, y unos 500 empleos directos estimados. Se conservó la fachada de 1939, el techo en diente de sierra y el reloj.",
    enlace: "/",
  },
  {
    tema: "MODO NORTE+",
    texto:
      "Es la plataforma digital de la Municipalidad para el Mercado del Norte, gratuita para los vecinos y para los comercios adheridos. Tiene tres espacios: Beneficios, para los ciudadanos; Negocios, para los comerciantes; y Datos, un tablero de indicadores agregados para la gestión municipal. Se abre desde el celular con un código QR, sin descarga obligatoria.",
    enlace: "/",
  },
  {
    tema: "Los Tucus",
    texto:
      "Son los puntos que te dan los locales de MODO NORTE+ cuando les comprás. Cada local tiene los suyos: los que juntás en un local son de ese local y se usan en ese mismo local. No son dinero: no se compran, no se venden ni se pasan a otra persona. Cada movimiento queda registrado y la Municipalidad lo audita.",
    enlace: "/mis-tucus",
  },
  {
    tema: "Cómo se suman Tucus",
    texto:
      "Cada local tiene su QR de los Tucus en el mostrador. Lo escaneás con el celular cuando pagás, con tu cuenta de MODO NORTE+, y le avisás a quien te atiende: el local te carga la compra y los Tucus salen del importe y de la regla de ese local (por ejemplo, 1 Tucu cada $1.000). Te llega el aviso al momento. Aunque no compres, el local te puede cargar la visita (una por día), que suma los Tucus que fija ese local.",
    enlace: "/mis-tucus",
  },
  {
    tema: "Beneficios y cupones",
    texto:
      "Los locales publican cupones: descuentos, promociones y regalos. Elegís un beneficio, tocás «Quiero este cupón» y te da un código que mostrás en el local; el código dura 10 minutos y el local lo confirma en su mostrador. Cada local decide y financia sus propios beneficios, con sus cupos, vigencia y condiciones. Algunos cupones se pagan con Tucus de ese local: esos los ven en la billetera los clientes que ya tienen Tucus ahí.",
    enlace: "/beneficios",
  },
  {
    tema: "Quién financia los beneficios",
    texto:
      "Cada local financia sus descuentos y recompensas. La Municipalidad sostiene la plataforma, no los canjes. Los comercios conservan el control de sus precios, ofertas y decisiones.",
    enlace: "/beneficios",
  },
  {
    tema: "Cómo ingresar",
    texto:
      "El ingreso de los vecinos va a ser con CiDiTuc, la identidad digital de la Municipalidad, y todavía no está habilitado: se abre próximamente y no hace falta registrarse. Los comercios y el personal municipal entran con correo y contraseña, con la cuenta que les dio la Municipalidad. Si alguien olvidó la contraseña o no le anda la clave temporal, se la pide de nuevo a la Dirección de Inteligencia Artificial de la Municipalidad, que es la que crea las cuentas de los comercios. Para probar la plataforma hay accesos de demostración en la página de ingreso.",
    enlace: "/ingresar",
  },
  {
    tema: "Sumar un comercio",
    texto:
      "Es gratis y no hace falta tener una cuenta. Hay que postularse con un formulario corto: los datos de quien responde (nombre, DNI o CUIL, correo y WhatsApp) y los del local (nombre, rubro y descripción; si ya tiene un puesto, cuál). La Municipalidad revisa la postulación y responde al WhatsApp que dejó la persona; postularse no asegura un lugar. Si la acepta, le pasa una clave temporal y el local aparece en el directorio. Después se entra, se cambia la clave por una propia y se suman el logo, las fotos, los horarios y los beneficios.",
    enlace: "/negocios/postular",
  },
  {
    tema: "Herramientas para comerciantes",
    texto:
      "Hoy: la ficha del local en el directorio, los cupones publicados y los Tucus. Llegan más adelante: costos y rentabilidad, fotografía con IA, clientes y opiniones, gestión comercial, y asistente y capacitación.",
    enlace: "/negocios",
  },
];

export interface LocalParaMigue {
  nombre: string;
  slug: string;
  rubro: string;
  ubicacion: string;
  horarios: string | null;
  esEjemplo: boolean;
}

export interface CuponParaMigue {
  titulo: string;
  sello: string;
  local: string;
  slugLocal: string;
  vence: string;
  diasYHorarios: string | null;
  esEjemplo: boolean;
}

export interface DatosPublicosMigue {
  locales: LocalParaMigue[];
  cupones: CuponParaMigue[];
}

/** Cuántos locales y cupones entran en el prompt: más no hace falta y encarece cada pregunta. */
export const MAXIMO_LOCALES = 80;
export const MAXIMO_CUPONES = 30;

/** Lo que va dentro de <datos> no puede cerrar la etiqueta ni abrir otra. */
export function escaparDatos(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\s+/g, " ").trim();
}

/** Los datos, en texto, dentro de <datos>…</datos>. */
export function datosEnTexto(d: DatosPublicosMigue): string {
  const lineas: string[] = ["<datos>", "Lo que dice el sitio:"];
  for (const f of FICHAS_DEL_SITIO) lineas.push(`- ${f.tema}: ${escaparDatos(f.texto)}`);

  lineas.push("", "Páginas del sitio (para ENLACE):");
  for (const p of PAGINAS_PARA_MIGUE) lineas.push(`- ${p.ruta}: ${p.nombre}, ${p.para}`);

  const hayEjemplos = d.locales.some((l) => l.esEjemplo) || d.cupones.some((c) => c.esEjemplo);
  lineas.push("", `Locales en el directorio (${d.locales.length}):`);
  if (d.locales.length === 0) lineas.push("- Todavía no hay locales publicados.");
  for (const l of d.locales.slice(0, MAXIMO_LOCALES)) {
    const partes = [escaparDatos(l.nombre), escaparDatos(l.rubro), escaparDatos(l.ubicacion)];
    if (l.horarios) partes.push(`horarios: ${escaparDatos(l.horarios)}`);
    if (l.esEjemplo) partes.push("DE EJEMPLO");
    lineas.push(`- ${partes.join(" · ")} (ENLACE: /locales/${l.slug})`);
  }

  lineas.push("", `Beneficios a la vista hoy (${d.cupones.length}):`);
  if (d.cupones.length === 0) lineas.push("- Hoy no hay beneficios publicados.");
  for (const c of d.cupones.slice(0, MAXIMO_CUPONES)) {
    const partes = [`${escaparDatos(c.sello)}: ${escaparDatos(c.titulo)}`, `en ${escaparDatos(c.local)}`, `hasta el ${escaparDatos(c.vence)}`];
    if (c.diasYHorarios) partes.push(escaparDatos(c.diasYHorarios));
    if (c.esEjemplo) partes.push("DE EJEMPLO");
    lineas.push(`- ${partes.join(" · ")}`);
  }
  if (hayEjemplos) {
    lineas.push("", "Los marcados DE EJEMPLO no son comercios ni ofertas reales: están para mostrar cómo funciona la plataforma.");
  }
  lineas.push("</datos>");
  return lineas.join("\n");
}

/** Las rutas de los locales de los datos: los únicos /locales/<slug> que se muestran como botón. */
export function rutasDeLocales(d: DatosPublicosMigue): Map<string, string> {
  return new Map(d.locales.map((l) => [`/locales/${l.slug}`, l.nombre]));
}
