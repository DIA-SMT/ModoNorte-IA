/**
 * La cara de Migue (public/migue/retrato.webp, 320×320, sacada de la
 * ilustración oficial del Mercado; ver public/migue/LEEME.md). Con un `<img>`
 * común, como pide el estándar DIA (05-migue §9).
 *
 * El `alt` va vacío a propósito: Migue acompaña siempre a un texto que ya dice
 * «Migue» (el nombre del botón, el título del panel).
 */
export function RetratoMigue({ className = "", prioridad = false }: { className?: string; prioridad?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- archivo estático de public/migue, sin el optimizador.
    <img
      src="/migue/retrato.webp"
      alt=""
      width={320}
      height={320}
      loading={prioridad ? "eager" : "lazy"}
      decoding="async"
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  );
}
