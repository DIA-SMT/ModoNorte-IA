"use client";

import { useEffect, useState } from "react";

/*
  El saldo grande del inicio, con el ojito para taparlo, como en las
  billeteras: quien muestra el celular en la caja no tiene por qué mostrar
  cuánto tiene. La preferencia queda guardada en este celular.
*/

const CLAVE = "tucus-saldo-oculto";
const NUMERO = new Intl.NumberFormat("es-AR");

export function SaldoALaVista({ total }: { total: number }) {
  const [oculto, setOculto] = useState(false);

  useEffect(() => {
    try {
      setOculto(localStorage.getItem(CLAVE) === "1");
    } catch {
      // Sin almacenamiento (modo privado estricto): queda a la vista.
    }
  }, []);

  function alternar() {
    setOculto((antes) => {
      const ahora = !antes;
      try {
        localStorage.setItem(CLAVE, ahora ? "1" : "0");
      } catch {
        // Igual cambia en pantalla.
      }
      return ahora;
    });
  }

  return (
    <div className="flex items-center justify-center gap-3 lg:justify-start">
      <p className="text-6xl leading-none font-bold tracking-tight tabular-nums" aria-live="polite">
        {oculto ? (
          <>
            <span aria-hidden="true">✱✱✱</span>
            <span className="sr-only">Saldo oculto</span>
          </>
        ) : (
          NUMERO.format(total)
        )}
      </p>
      <button
        type="button"
        onClick={alternar}
        aria-label={oculto ? "Mostrar el saldo" : "Ocultar el saldo"}
        aria-pressed={oculto}
        className="grid size-11 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/15"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6">
          {oculto ? (
            <>
              <path d="M3 10c2.5 3 5.5 4.5 9 4.5s6.5-1.5 9-4.5" />
              <path d="M6.5 13.2 5 15.5M12 14.5V17M17.5 13.2 19 15.5" />
            </>
          ) : (
            <>
              <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
