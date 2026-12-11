"use client";

import "./globals.css";

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * La última red: se muestra cuando falla el layout raíz, que es lo único que
 * `error.tsx` no alcanza a atajar. Reemplaza al layout entero, así que trae su
 * propio `<html>` y `<body>` y no usa nada del sitio —ni el encabezado ni las
 * tipografías—: si esto se está viendo, no se puede dar por bueno nada de eso.
 *
 * Igual que `error.tsx`, no muestra el error.
 */
export default function ErrorGlobal({ error, reset }: Props) {
  return (
    <html lang="es-AR">
      <body className="grid min-h-dvh place-items-center bg-papel-50 px-5 py-16 text-tinta-900">
        <main className="max-w-xl">
          <p className="volanta text-municipal-600">Mercado del Norte</p>
          <h1 className="titulo mt-5 text-4xl">El sitio no está disponible</h1>
          <p className="mt-6 text-lg leading-relaxed text-slate-600">
            Tuvimos un problema de nuestro lado. Esperá un momento y volvé a
            probar.
          </p>
          {error.digest && (
            <p className="mt-4 text-sm text-slate-500">
              Código para avisarnos:{" "}
              <span className="font-medium">{error.digest}</span>
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            className="mt-9 inline-flex h-12 cursor-pointer items-center rounded-lg bg-tinta-900 px-6 text-base font-medium text-white transition-colors hover:bg-municipal-600"
          >
            Probar de nuevo
          </button>
        </main>
      </body>
    </html>
  );
}
