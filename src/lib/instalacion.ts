/*
  Desde qué tipo de aparato y navegador se abrió la app de Tucus, para
  explicar cómo instalarla. Es una regla pura: se prueba sin navegador.

  · iPhone y iPad: se instala a mano, desde «Compartir → Agregar a inicio».
    El iPad moderno se presenta como una Mac, pero con pantalla táctil.
  · Android: Chrome a veces ofrece el botón solo (`beforeinstallprompt`) y a
    veces no (lo decide según cuánto se usó la página); si no, desde el menú.
  · Dentro de Instagram, Facebook o TikTok no se puede instalar: hay que abrir
    el enlace en el navegador.
  · El resto (una computadora) no se trata como celular.
*/

export type Plataforma = "iphone" | "android" | "computadora";

export interface Aparato {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
}

export function plataformaDe({ userAgent, platform = "", maxTouchPoints = 0 }: Aparato): Plataforma {
  if (/iphone|ipad|ipod/i.test(userAgent)) return "iphone";
  if (platform === "MacIntel" && maxTouchPoints > 1) return "iphone";
  if (/android/i.test(userAgent)) return "android";
  return "computadora";
}

/** ¿Se abrió dentro de otra app (Instagram, Facebook, TikTok…), donde no se puede instalar? */
export function dentroDeOtraApp(userAgent: string): boolean {
  return /instagram|fban|fbav|fb_iab|tiktok|bytedancewebview|line\//i.test(userAgent);
}

/*
  Con qué navegador: cada uno tiene «Compartir» o el menú en otro lugar, y los
  pasos a mano tienen que nombrar lo que la persona ve. En el iPhone todos usan
  el motor de Safari, pero cada uno dibuja sus botones donde quiere.
*/
export type Navegador = "safari" | "chrome" | "edge" | "firefox" | "samsung" | "opera" | "otro";

export function navegadorDe(userAgent: string): Navegador {
  // El orden importa: Edge, Opera y Samsung también dicen «Chrome» y «Safari».
  if (/EdgiOS|EdgA|Edg\//.test(userAgent)) return "edge";
  if (/FxiOS|Firefox\//.test(userAgent)) return "firefox";
  if (/SamsungBrowser/.test(userAgent)) return "samsung";
  if (/OPiOS|OPR\/|OPT\//.test(userAgent)) return "opera";
  if (/CriOS|Chrome\//.test(userAgent)) return "chrome";
  if (/iPhone|iPad|iPod|Macintosh/.test(userAgent) && /Version\/[\d.]+.*Safari/.test(userAgent)) return "safari";
  return "otro";
}

/**
 * ¿Es un iPhone anterior a iOS 16.4? Hasta ahí, sólo Safari podía agregar
 * una página a la pantalla de inicio; Chrome, Edge o Firefox no.
 */
export function iphoneSoloConSafari(userAgent: string): boolean {
  const version = /(?:iPhone|CPU) OS (\d+)_(\d+)/.exec(userAgent);
  if (!version) return false;
  const mayor = Number(version[1]);
  const menor = Number(version[2]);
  return mayor < 16 || (mayor === 16 && menor < 4);
}

/**
 * ¿Este navegador avisa que la página se puede instalar (`beforeinstallprompt`)?
 * Los que se basan en Chrome, en Android. Con ellos el botón instala directo;
 * con el resto, la instalación es a mano.
 */
export function instalaConBoton(plataforma: Plataforma, navegador: Navegador): boolean {
  return plataforma === "android" && ["chrome", "edge", "samsung", "opera"].includes(navegador);
}

/**
 * El aviso de «se puede instalar» llega una sola vez y puede llegar antes de
 * que la página termine de cargar su JavaScript: este script, en el HTML del
 * marco de cada app, lo guarda apenas llega para que el botón «Instalar» lo
 * use después (`CapturaDeInstalacion`).
 */
export const CAPTURA_TEMPRANA_DE_INSTALACION =
  'window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__instalacionPendiente=e});' +
  'window.addEventListener("appinstalled",function(){window.__instalacionPendiente=null});';
