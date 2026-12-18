// Cómo sigue Migue una charla informal, con el modelo de verdad. Es una prueba
// a mano para cuando se toca el prompt: NO es parte de los tests (cada corrida
// cuesta unas consultas).
//   npx tsx --env-file=.env.local scripts/migue-charla.mts
// Usa la clave de OpenRouter de .env.local y los datos de prueba: no toca ninguna base.
import { configMigue } from "../src/lib/migue/config.ts";
import { datosDePrueba } from "../src/lib/migue/datos-de-prueba.ts";
import type { Turno } from "../src/lib/migue/limites.ts";
import { responderPublico } from "../src/lib/migue/publico.ts";

const c = configMigue();
if (!c.clave) throw new Error("Falta OPENROUTER_API_KEY");
const deps = { conexion: { clave: c.clave, modelo: c.modelo, url: c.url, referer: null }, // Sin tope Migue nunca llama al modelo: acá uno de mentira que siempre deja pasar.
  tope: { base: { $queryRaw: async <T,>() => [{ consultas: 1, total: 1 }] as T }, secreto: "x".repeat(32), topes: { persona: 99, global: 99 } }, datos: async () => datosDePrueba() };

const charlas = [
  ["q onda migue", "meta perro, vos todo bien?", "la legal, vos sabes", "jaja sos un crack", "posta, y los tucus se vencen?"],
];
for (const charla of charlas) {
  const historial: Turno[] = [];
  console.log("\n────────");
  for (const pregunta of charla) {
    const r = await responderPublico(deps, { pregunta, historial: [...historial] }, null);
    console.log(`▶ ${pregunta}\n  ${r.respuesta.replace(/\n+/g, "\n  ")}  [${r.resultado}]`);
    historial.push({ rol: "usuario", texto: pregunta }, { rol: "migue", texto: r.respuesta });
  }
}
