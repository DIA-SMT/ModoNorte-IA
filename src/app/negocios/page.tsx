import type { Metadata } from "next";

import { Funciones } from "@/components/plataforma/funciones";
import { MarcoPlataforma } from "@/components/plataforma/marco";
import { PanelComerciante } from "@/components/plataforma/panel-comerciante";

export const metadata: Metadata = { title: "MODO NORTE+ Negocios" };

const HERRAMIENTAS = [
  {
    nombre: "Costos y rentabilidad",
    texto:
      "Calcular insumos, gastos, precios y márgenes. Simular descuentos antes de publicarlos.",
  },
  {
    nombre: "Fotografía con IA",
    texto:
      "Mejorar imágenes reales de productos y generar catálogos sin alterar engañosamente su apariencia.",
  },
  {
    nombre: "Marketing y promociones",
    texto:
      "Crear textos y piezas publicitarias. Publicar ofertas en la aplicación ciudadana.",
  },
  {
    nombre: "Clientes y opiniones",
    texto:
      "Organizar contactos autorizados, responder consultas y analizar comentarios y sugerencias.",
  },
  {
    nombre: "Gestión comercial",
    texto:
      "Registrar ventas e inventario, controlar stock y detectar oportunidades de mejora.",
  },
  {
    nombre: "Asistente y capacitación",
    texto:
      "Consultar a la IA sobre el negocio y aprender a usar las herramientas digitales.",
  },
];

export default function Negocios() {
  return (
    <MarcoPlataforma
      seccion="negocios"
      volanta="MODO NORTE+ Negocios · Para comerciantes"
      titulo="Tecnología para crecer"
      enfasis={["crecer"]}
      bajada="Herramientas concretas para acompañar a quienes invierten y trabajan en el Mercado del Norte: un espacio de trabajo digital con un asistente de IA que aprovecha la información de tu propio local. Vos conservás el control de tus precios, ofertas y decisiones."
    >
      <div className="space-y-20">
        <Funciones
          titulo="Seis herramientas"
          funciones={HERRAMIENTAS}
          columnas={3}
        />
        <PanelComerciante />
      </div>
    </MarcoPlataforma>
  );
}
