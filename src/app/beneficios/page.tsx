import type { Metadata } from "next";

import { Revelar } from "@/components/movimiento/revelar";
import { Funciones } from "@/components/plataforma/funciones";
import { GrillaBeneficios } from "@/components/plataforma/grilla-beneficios";
import { MarcoPlataforma } from "@/components/plataforma/marco";

export const metadata: Metadata = { title: "MODO NORTE+ Beneficios" };

const FUNCIONES = [
  {
    nombre: "Descuentos y promociones",
    texto:
      "Cupones por comercio, ofertas especiales y beneficios en horarios de menor demanda.",
  },
  {
    nombre: "Fidelización",
    texto:
      "Puntos o sellos por compras en cada local y un pasaporte digital para descubrir el mercado.",
  },
  {
    nombre: "Explorar el mercado",
    texto:
      "Directorio de locales, productos, horarios, agenda de eventos y actividades.",
  },
  {
    nombre: "Participación ciudadana",
    texto:
      "Opiniones, consultas y sugerencias; intercambio directo con los comercios.",
  },
];

export default function Beneficios() {
  return (
    <MarcoPlataforma
      volanta="MODO NORTE+ Beneficios · Para ciudadanos"
      titulo="Motivos para volver al Mercado"
      enfasis={["volver"]}
      bajada="Una aplicación gratuita para descubrir el Mercado, aprovechar sus promociones y sumar recompensas. Se abre desde el celular con un código QR, sin descarga obligatoria."
    >
      <Funciones funciones={FUNCIONES} />

      <Revelar className="mt-20">
        <h2 className="titulo text-4xl text-tinta-900">Promociones de hoy</h2>
      </Revelar>
      <div className="mt-8">
        <GrillaBeneficios />
      </div>
    </MarcoPlataforma>
  );
}
