"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";

import { cn } from "@/lib/cn";

/**
 * Prende `visible` la primera vez que el elemento entra en pantalla.
 * Una sola vez: lo que ya apareció no vuelve a esconderse al subir.
 */
export function useEnPantalla<T extends Element>(margen = "0px 0px -12% 0px") {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setVisible(true);
          observador.disconnect();
        }
      },
      { rootMargin: margen, threshold: 0.08 },
    );
    observador.observe(el);
    return () => observador.disconnect();
  }, [margen]);

  return { ref, visible };
}

interface PropsRevelar {
  children: ReactNode;
  /** Cómo entra: sube (por defecto), de costado, enfocándose o como cortina. */
  modo?: "subir" | "izquierda" | "derecha" | "foco" | "cortina";
  /** Demora en milisegundos, para escalonar hermanos. */
  demora?: number;
  como?: ElementType;
  className?: string;
  style?: CSSProperties;
}

/** Envuelve algo que aparece al entrar en pantalla. El movimiento es CSS. */
export function Revelar({
  children,
  modo = "subir",
  demora = 0,
  como: Etiqueta = "div",
  className,
  style,
}: PropsRevelar) {
  const { ref, visible } = useEnPantalla<HTMLElement>();
  return (
    <Etiqueta
      ref={ref}
      data-modo={modo}
      data-visible={visible}
      className={cn("revelar", className)}
      style={{ "--demora": `${demora}ms`, ...style } as CSSProperties}
    >
      {children}
    </Etiqueta>
  );
}

interface PropsTitulo {
  texto: string;
  como?: "h1" | "h2" | "h3" | "p";
  className?: string;
  /** Palabras que van en itálica, como acento. */
  enfasis?: string[];
  demora?: number;
  /** Milisegundos entre palabra y palabra. */
  paso?: number;
}

/** Título que sube palabra por palabra. */
export function TituloRevelado({
  texto,
  como: Etiqueta = "h2",
  className,
  enfasis = [],
  demora = 0,
  paso = 70,
}: PropsTitulo) {
  const { ref, visible } = useEnPantalla<HTMLHeadingElement>();
  const palabras = texto.split(" ");
  return (
    <Etiqueta
      ref={ref}
      data-visible={visible}
      aria-label={texto}
      className={className}
    >
      {palabras.map((palabra, i) => (
        <span key={i} aria-hidden="true">
          <span className="palabra">
            <span
              className={cn(
                enfasis.includes(palabra.replace(/[.,;:¿?¡!]/g, "")) &&
                  "italic",
              )}
              style={{ "--demora": `${demora + i * paso}ms` } as CSSProperties}
            >
              {palabra}
            </span>
          </span>
          {i < palabras.length - 1 ? " " : null}
        </span>
      ))}
    </Etiqueta>
  );
}
