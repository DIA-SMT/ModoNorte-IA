import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // 75 es el de siempre; 90 lo usan las fotos grandes, donde la compresión
    // se nota.
    qualities: [75, 90],
  },
};

export default nextConfig;
