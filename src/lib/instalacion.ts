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
