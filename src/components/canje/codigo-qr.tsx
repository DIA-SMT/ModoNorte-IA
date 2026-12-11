import QRCode from "qrcode";

import { cn } from "@/lib/cn";

interface Props {
  /** Lo que va adentro del QR: la URL de confirmación, con el código. */
  contenido: string;
  /** Qué es, para quien no lo ve. Por defecto, el de un cupón. */
  alt?: string;
  className?: string;
}

/**
 * Un QR dibujado en el servidor, como SVG.
 *
 * Tres decisiones, y las tres son para que una cámara lo lea al primer
 * intento desde otra pantalla:
 *
 *  · **Negro sobre blanco**, no los colores del sitio. Los lectores buscan
 *    contraste; un QR azul sobre papel es más lindo y falla más.
 *  · **Margen de cuatro módulos** alrededor (la «zona de silencio» del
 *    estándar). Va adentro del propio SVG, así que ninguna tarjeta ni borde
 *    redondeado se lo puede comer.
 *  · **Corrección de errores M**: tolera un 15 % de daño —un reflejo, un dedo
 *    en una esquina— sin que el dibujo se vuelva tan denso que los módulos
 *    queden chicos en un celular.
 *
 * Sale como `<img>` con el SVG en una URL `data:` y no incrustado en el HTML:
 * así lo que arma la librería no se interpreta como marcado de la página. La
 * dirección no se escribe en ningún `href` ni atributo: va dibujada. (En
 * desarrollo React agrega al HTML datos de depuración con las props de los
 * componentes de servidor, y ahí sí aparece; en producción, no. De todos
 * modos esta página la ve sólo el dueño del código.)
 *
 * El texto alternativo no repite el código: quien no ve el QR tiene, al lado,
 * el código corto para dictar.
 */
export async function CodigoQr({
  contenido,
  alt = "Código QR de tu cupón",
  className,
}: Props) {
  const svg = await QRCode.toString(contenido, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 4,
    color: { dark: "#000000", light: "#ffffff" },
  });

  return (
    // eslint-disable-next-line @next/next/no-img-element -- es un SVG en línea: no hay nada que `next/image` pueda optimizar.
    <img
      src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`}
      alt={alt}
      width={240}
      height={240}
      draggable={false}
      className={cn("block aspect-square bg-white", className)}
    />
  );
}
