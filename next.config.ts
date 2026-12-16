import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // El logo y la portada de un comercio se suben por Server Actions, que por
    // defecto cortan en 1 MB. Las imágenes se aceptan hasta 5 MB
    // (`TAMANIO_MAXIMO_BYTES` en src/lib/storage.ts) y un formulario puede
    // llevar dos; 8 MB deja margen para el resto de los campos.
    //
    // ⚠️ nginx tiene su propio tope (`client_max_body_size`, en
    // scripts/vps-nginx.sh) y corta antes que esto si es más chico.
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
  images: {
    // 75 es el de siempre; 90 lo usan las fotos grandes, donde la compresión
    // se nota.
    qualities: [75, 90],
    /**
     * De qué rutas de este sitio puede leer `next/image`.
     *
     * Las imágenes que suben los comercios se sirven desde `/archivos` (ver
     * src/app/archivos). Son rutas locales, así que no hace falta
     * `remotePatterns` —eso es para otros dominios—: alcanza con que la ruta
     * esté permitida acá.
     *
     * La lista es explícita y no «cualquier ruta»: el optimizador se pide el
     * original a sí mismo, con las cookies de nadie, y no hay motivo para que
     * pueda ir a buscar una página o una ruta de la plataforma. Las otras dos
     * entradas son las imágenes que el sitio ya usaba, en `public/`. Las que
     * se importan desde el código (`/_next/static/media`) las agrega Next solo.
     */
    localPatterns: [
      { pathname: "/archivos/**" },
      { pathname: "/mercado/**" },
      { pathname: "/logo.png" },
      { pathname: "/tucus/**" },
    ],
  },
};

export default nextConfig;
