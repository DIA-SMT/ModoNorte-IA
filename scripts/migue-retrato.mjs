/**
 * La cara de Migue para la burbuja y la cabecera del chat (public/migue/retrato.webp),
 * a partir de la ilustración oficial que aportó la Municipalidad para el
 * Mercado (public/tucus/migue.webp, 480×480). Solo se recorta y se achica: el
 * personaje no se redibuja ni se genera.
 *
 *   node scripts/migue-retrato.mjs
 *
 * Reproducible: con la misma ilustración da el mismo archivo (el SHA-256 está
 * en public/migue/LEEME.md).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const ORIGEN = "public/tucus/migue.webp";
const DESTINO = "public/migue/retrato.webp";

// La cara está a la derecha del cuadro (a la izquierda, el cartel del Mercado):
// un cuadrado de 400 px que la centra.
await sharp(ORIGEN)
  .extract({ left: 80, top: 0, width: 400, height: 400 })
  .resize(320, 320)
  .webp({ quality: 86, effort: 6 })
  .toFile(DESTINO);

const sha = createHash("sha256").update(readFileSync(DESTINO)).digest("hex");
console.log(`${DESTINO} 320×320 · SHA-256 ${sha}`);
