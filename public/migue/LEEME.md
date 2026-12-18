# Migue: la imagen

Migue es el asistente con IA de los sistemas municipales (estándar DIA,
`05-migue`). El de MODO NORTE+ usa la **ilustración oficial que aportó la
Municipalidad para el Mercado** (`public/tucus/migue.webp`, 480×480: Migue con
anteojos verdes, camisa clara y delantal, frente al cartel del Mercado del Norte).

| Archivo | Qué es | SHA-256 |
|---|---|---|
| `retrato.webp` | La cara, 320×320, **opaca** (el fondo es el de la ilustración). Para la burbuja, la cabecera y la bienvenida del chat | `32cf0fc3b7228f99eb81bb353e27c3b2822ec6374122ebbe2c72e170501d608c` |

Lo usa `src/components/migue/retrato-migue.tsx`. El `alt` va vacío: el botón y
el panel ya dicen «Migue».

## Cómo se regenera

```bash
node scripts/migue-retrato.mjs
```

Solo recorta y achica la ilustración: el personaje no se redibuja ni se genera.
Se sirve con un `<img>` común, sin el optimizador de Next.
