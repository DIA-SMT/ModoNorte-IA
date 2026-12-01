import { Ciclo } from "@/components/sitio/ciclo";
import { Ecosistema } from "@/components/sitio/ecosistema";
import { Encabezado } from "@/components/sitio/encabezado";
import { Hero } from "@/components/sitio/hero";
import { LineaDeTiempo } from "@/components/sitio/linea-de-tiempo";
import { Manifiesto } from "@/components/sitio/manifiesto";
import { NuevoMercado } from "@/components/sitio/nuevo-mercado";
import { Pie } from "@/components/sitio/pie";
import { Sistema } from "@/components/sitio/sistema";
import { Reinauguracion } from "@/components/sitio/reinauguracion";

export default function Inicio() {
  return (
    <>
      <Encabezado />
      <main>
        <Hero />
        <Manifiesto />
        <LineaDeTiempo />
        <NuevoMercado />
        <Ecosistema />
        <Ciclo />
        <Sistema />
        <Reinauguracion />
      </main>
      <Pie />
    </>
  );
}
