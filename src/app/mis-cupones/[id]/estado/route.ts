import { NextResponse } from "next/server";

import { estadoEfectivoDelCanje } from "@/lib/canjes";
import { estadoDelCanjeDelUsuario } from "@/lib/canjes-datos";
import { obtenerSesion } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Nunca se guarda: es el estado de un canje en este instante, y es de una persona. */
const SIN_CACHE = { "Cache-Control": "no-store" } as const;

/**
 * En qué quedó un canje **de quien pregunta**. Lo consulta cada tres segundos
 * la pantalla del QR (`SeguimientoDelCanje`) para enterarse de que el comercio
 * confirmó.
 *
 * Devuelve `{ estado }` y nada más: ni el código, ni el cupón, ni quién lo
 * confirmó. El estado es el efectivo —un EMITIDO que ya pasó su hora sale
 * como VENCIDO—, igual que en la página.
 *
 * Un canje de otra persona responde **exactamente lo mismo** que uno que no
 * existe o que un id mal formado: 404 con el mismo cuerpo. Así este endpoint
 * no sirve para averiguar qué ids de canje hay.
 *
 * Sin sesión, 401. (Al navegador rara vez le llega: sin cookie, el middleware
 * redirige `/mis-cupones/*` al ingreso antes.)
 */
export async function GET(
  _peticion: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const sesion = await obtenerSesion();
  if (!sesion) {
    return NextResponse.json(
      { error: "sin-sesion" },
      { status: 401, headers: SIN_CACHE },
    );
  }

  const { id } = await params;
  const canje = await estadoDelCanjeDelUsuario(sesion.id, id);
  if (!canje) {
    return NextResponse.json(
      { error: "no-encontrado" },
      { status: 404, headers: SIN_CACHE },
    );
  }

  return NextResponse.json(
    { estado: estadoEfectivoDelCanje(canje, new Date()) },
    { headers: SIN_CACHE },
  );
}
