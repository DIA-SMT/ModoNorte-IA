/**
 * Contenido histórico del sitio.
 *
 * Cada dato sale de una fuente publicada (ver docs/fuentes.md). Donde las
 * fuentes no coinciden —la fecha del primer mercado, el día exacto de la
 * inauguración de 1939— el texto usa la forma en la que todas acuerdan
 * («hacia 1880», «diciembre de 1939») en vez de elegir una.
 */

/** Jueves 10 de diciembre de 2026, 19 h de Tucumán (UTC−3). */
export const REINAUGURACION = "2026-12-10T19:00:00-03:00";

export interface Hito {
  anio: string;
  /** Aclaración chica al lado del año: «hacia», «década de»… */
  prefijo?: string;
  titulo: string;
  texto: string;
  cita?: { texto: string; autor: string };
  /** `memoria` va en papel sepia; `presente`, en blanco y azul. */
  epoca: "memoria" | "presente";
  /** Dibujo de la lámina. */
  motivo: "carreta" | "arcos" | "almenas" | "pico" | "reloj" | "puesto" | "sello" | "candado" | "andamio" | "sol";
  /** Foto de archivo. Ruta dentro de /public. Sin foto, va la lámina dibujada. */
  foto?: string;
  /** Pie de la foto: qué muestra y de dónde sale. */
  pie?: string;
}

export const HITOS: Hito[] = [
  {
    anio: "1860",
    prefijo: "Década de",
    titulo: "El Mercado del Algarrobo",
    texto:
      "En el borde de la ciudad de entonces, un cuadrado de galerías recibía a las carretas que llegaban cargadas del campo. En 1868 un decreto municipal ya se ocupaba de su higiene.",
    epoca: "memoria",
    motivo: "carreta",
    foto: "/mercado/historia/1860-carretas.webp",
    pie: "Carretas en el mercado · Archivo La Gaceta",
  },
  {
    anio: "1880",
    prefijo: "Hacia",
    titulo: "Nace el Mercado del Norte",
    texto:
      "Sobre el mismo predio se levanta el primer edificio con el nombre que la ciudad no iba a soltar más. La esquina de Mendoza y Maipú empieza a ser punto de encuentro.",
    epoca: "memoria",
    motivo: "arcos",
    foto: "/mercado/historia/1880-viejo-mercado.webp",
    pie: "Interior del viejo mercado · Archivo La Gaceta",
  },
  {
    anio: "1900",
    prefijo: "Comienzos del",
    titulo: "Almenas y torrecillas",
    texto:
      "Una remodelación le da un aire de castillo: exterior almenado, diecisiete locales y, en el centro, un quiosco de estilo inglés.",
    epoca: "memoria",
    motivo: "almenas",
    foto: "/mercado/historia/1900-calle-maipu.webp",
    pie: "Calle Maipú, postal de época · Archivo La Gaceta",
  },
  {
    anio: "1938",
    titulo: "La despedida del viejo mercado",
    texto:
      "Se demuele el edificio antiguo y los puesteros se mudan a un mercado provisorio en el pasaje Padilla, mientras en la esquina crece una obra de hormigón como la ciudad no había visto.",
    cita: {
      texto: "El viejo Mercado del Norte, que vivirá en el recuerdo",
      autor: "La Gaceta, 16 de julio de 1938",
    },
    epoca: "memoria",
    motivo: "pico",
    foto: "/mercado/historia/1938-demolicion.webp",
    pie: "La demolición en el diario, 1938 · Archivo La Gaceta",
  },
  {
    anio: "1939",
    prefijo: "Diciembre de",
    titulo: "Mercado Frigorífico Central",
    texto:
      "Abre el edificio que conocemos: líneas modernas, accesos art déco y un reloj coronando la esquina. Doscientos cincuenta puestos, cámaras frigoríficas, fábrica de hielo y un monorriel para la carne. La primera mañana lo recorrieron unas veinte mil personas.",
    epoca: "memoria",
    motivo: "reloj",
    foto: "/mercado/historia/1939-carniceros.webp",
    pie: "Puesteros del nuevo mercado · Archivo La Gaceta",
  },
  {
    anio: "1979",
    prefijo: "Los años de",
    titulo: "Pizza de parado",
    texto:
      "Cofias y guardapolvos blancos, fiambrerías, pastas a la vista, empanadas y humitas. Y una costumbre bien tucumana: comer en la barra, de pie y a las apuradas. En 1979 abre la Pizzería Polo.",
    cita: {
      texto: "A la gente le gustaba ese folclore del mercado",
      autor: "Marta Zacher, Pizzería Polo",
    },
    epoca: "memoria",
    motivo: "puesto",
    foto: "/mercado/historia/1980-interior.webp",
    pie: "Los pasillos a comienzos de los 80 · AyC Revista",
  },
  {
    anio: "2005",
    titulo: "Patrimonio de todos",
    texto:
      "Declarado Patrimonio de la Ciudad en 1991, la ley provincial 7.535 lo reconoce en 2005 como Patrimonio Histórico de Tucumán. El edificio ya no puede demolerse.",
    epoca: "memoria",
    motivo: "sello",
    foto: "/mercado/historia/2005-techo.webp",
    pie: "El techo en diente de sierra, rasgo protegido · Prensa SMT",
  },
  {
    anio: "2021",
    prefijo: "Marzo de",
    titulo: "El silencio",
    texto:
      "Tras décadas sin mantenimiento, un desprendimiento en la esquina obliga a clausurarlo. Noventa y ocho puesteros dejan sus mostradores y la ciudad se queda sin su mercado.",
    epoca: "presente",
    motivo: "candado",
    foto: "/mercado/historia/2021-pasillos-vacios.webp",
    pie: "Los pasillos vacíos tras la clausura · La Gaceta",
  },
  {
    anio: "2023",
    titulo: "El reloj vuelve a andar",
    texto:
      "Con la obra en marcha desde 2022 y la fachada restaurada, un relojero tucumano reconstruye el reloj de la esquina a partir de fotos del original.",
    cita: {
      texto: "Mucha gente va a mirar este reloj; les dedico a ellos mi trabajo",
      autor: "Alejandro Sfeir, relojero",
    },
    epoca: "presente",
    motivo: "andamio",
    foto: "/mercado/historia/2023-fachada-restaurada.webp",
    pie: "La fachada restaurada, con el reloj en hora · AyC Revista",
  },
  {
    anio: "2026",
    prefijo: "10 de diciembre de",
    titulo: "Las puertas se abren otra vez",
    texto:
      "Ochenta y siete años después de aquel diciembre, el Mercado del Norte vuelve a recibir a los tucumanos, con su historia intacta y una vida nueva adentro.",
    epoca: "presente",
    motivo: "sol",
    foto: "/mercado/historia/2026-interior-lucarna.webp",
    pie: "La planta alta bajo la nueva lucarna, mayo de 2026 · Prensa SMT",
  },
];

export const CIFRAS = [
  { valor: 63, sufijo: "", rotulo: "locales comerciales", detalle: "en dos niveles" },
  { valor: 14, sufijo: "", rotulo: "islas", detalle: "siete por planta" },
  { valor: 1000, sufijo: " m²", prefijo: "+", rotulo: "de lucarna", detalle: "sobre el patio de comidas" },
  { valor: 4, sufijo: "", rotulo: "escaleras mecánicas", detalle: "más ascensores" },
  { valor: 200, sufijo: " m²", rotulo: "de espacio cultural", detalle: "municipal" },
  { valor: 500, sufijo: "", prefijo: "~", rotulo: "empleos directos", detalle: "estimados" },
] as const;
