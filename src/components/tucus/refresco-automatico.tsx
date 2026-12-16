"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Vuelve a pedirle la página al servidor cada tanto, mientras la pestaña está
 * a la vista. Es lo que hace que la caja vea aparecer a quien acaba de
 * escanear el QR sin tocar nada.
 *
 * No dibuja nada. Sin JavaScript, la página se actualiza recargándola.
 */
export function RefrescoAutomatico({ cadaMs = 4000 }: { cadaMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, cadaMs);
    return () => window.clearInterval(intervalo);
  }, [router, cadaMs]);

  return null;
}
