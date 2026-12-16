import { describe, expect, it } from "vitest";

import { codigoDeCaja } from "./tucus-qr";

const CODIGO = "XdOfq4zLnMpT7XyWRYtaEplM-4duyYZ4EGrdpHHFN48";

describe("codigoDeCaja", () => {
  it("toma el código de la dirección de una caja", () => {
    expect(codigoDeCaja(`https://mercadodelnorte.smt.gob.ar/mis-tucus/caja/${CODIGO}`)).toBe(CODIGO);
    expect(codigoDeCaja(` http://localhost:3004/mis-tucus/caja/${CODIGO}/ `)).toBe(CODIGO);
  });

  it("no acepta otra cosa", () => {
    expect(codigoDeCaja("hola")).toBeNull();
    expect(codigoDeCaja(`https://ejemplo.com/otra/${CODIGO}`)).toBeNull();
    expect(codigoDeCaja(`https://ejemplo.com/mis-tucus/caja/${CODIGO}/extra`)).toBeNull();
    expect(codigoDeCaja(`javascript:alert(1)//mis-tucus/caja/${CODIGO}`)).toBeNull();
    expect(codigoDeCaja("https://ejemplo.com/mis-tucus/caja/corto")).toBeNull();
    expect(codigoDeCaja(`https://ejemplo.com/mis-tucus/caja/${CODIGO}%2F..`)).toBeNull();
  });
});

describe("lectura de un QR de caja", () => {
  it("jsQR lee el QR que imprime el cartel y da el código", async () => {
    const { default: QRCode } = await import("qrcode");
    const { default: jsQR } = await import("jsqr");
    const direccion = `https://mercadodelnorte.smt.gob.ar/mis-tucus/caja/${CODIGO}`;
    const { modules } = QRCode.create(direccion, { errorCorrectionLevel: "M" });
    const escala = 4;
    const margen = 4 * escala;
    const lado = modules.size * escala + margen * 2;
    const pixeles = new Uint8ClampedArray(lado * lado * 4).fill(255);
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        const mx = Math.floor((x - margen) / escala);
        const my = Math.floor((y - margen) / escala);
        const negro = mx >= 0 && my >= 0 && mx < modules.size && my < modules.size && modules.get(my, mx);
        if (negro) pixeles.fill(0, (y * lado + x) * 4, (y * lado + x) * 4 + 3);
      }
    }
    const leido = jsQR(pixeles, lado, lado);
    expect(leido?.data).toBe(direccion);
    expect(codigoDeCaja(leido?.data ?? "")).toBe(CODIGO);
  });
});
