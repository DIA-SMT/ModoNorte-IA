import { describe, expect, it } from "vitest";

import { dentroDeOtraApp, instalaConBoton, iphoneSoloConSafari, navegadorDe, plataformaDe } from "./instalacion";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("plataformaDe", () => {
  it("reconoce el iPhone, también el iPad que se presenta como Mac", () => {
    expect(plataformaDe({ userAgent: IPHONE })).toBe("iphone");
    expect(plataformaDe({ userAgent: MAC, platform: "MacIntel", maxTouchPoints: 5 })).toBe("iphone");
  });

  it("reconoce Android", () => {
    expect(plataformaDe({ userAgent: ANDROID })).toBe("android");
  });

  it("una Mac o una PC es computadora", () => {
    expect(plataformaDe({ userAgent: MAC, platform: "MacIntel", maxTouchPoints: 0 })).toBe("computadora");
    expect(plataformaDe({ userAgent: WINDOWS, platform: "Win32" })).toBe("computadora");
  });
});

describe("dentroDeOtraApp", () => {
  it("detecta los navegadores de Instagram y Facebook", () => {
    expect(dentroDeOtraApp(`${IPHONE} Instagram 360.0.0.0`)).toBe(true);
    expect(dentroDeOtraApp(`${ANDROID} [FB_IAB/FB4A;FBAV/480.0.0]`)).toBe(true);
  });

  it("Safari y Chrome no", () => {
    expect(dentroDeOtraApp(IPHONE)).toBe(false);
    expect(dentroDeOtraApp(ANDROID)).toBe(false);
  });
});

describe("navegadorDe", () => {
  const CHROME_IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
  const EDGE_IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.2903.68 Mobile/15E148 Safari/605.1.15";
  const FIREFOX_IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15";
  const SAMSUNG =
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36";
  const EDGE_ANDROID =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.2903.70";
  const FIREFOX_ANDROID = "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0";
  const OPERA_ANDROID =
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 OPR/86.0.0.0";

  it("en el iPhone distingue Safari de Chrome, Edge y Firefox", () => {
    expect(navegadorDe(IPHONE)).toBe("safari");
    expect(navegadorDe(CHROME_IPHONE)).toBe("chrome");
    expect(navegadorDe(EDGE_IPHONE)).toBe("edge");
    expect(navegadorDe(FIREFOX_IPHONE)).toBe("firefox");
  });

  it("en Android distingue Chrome de Samsung, Edge, Opera y Firefox", () => {
    expect(navegadorDe(ANDROID)).toBe("chrome");
    expect(navegadorDe(SAMSUNG)).toBe("samsung");
    expect(navegadorDe(EDGE_ANDROID)).toBe("edge");
    expect(navegadorDe(OPERA_ANDROID)).toBe("opera");
    expect(navegadorDe(FIREFOX_ANDROID)).toBe("firefox");
  });

  it("lo que no reconoce es «otro»", () => {
    expect(navegadorDe("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Mobile")).toBe("otro");
  });
});

describe("iphoneSoloConSafari", () => {
  it("antes de iOS 16.4 sólo Safari agrega a inicio", () => {
    expect(iphoneSoloConSafari(IPHONE.replace("18_2", "16_3"))).toBe(true);
    expect(iphoneSoloConSafari(IPHONE.replace("18_2", "15_7"))).toBe(true);
  });

  it("desde iOS 16.4 cualquier navegador puede", () => {
    expect(iphoneSoloConSafari(IPHONE.replace("18_2", "16_4"))).toBe(false);
    expect(iphoneSoloConSafari(IPHONE)).toBe(false);
  });

  it("fuera del iPhone no corre", () => {
    expect(iphoneSoloConSafari(ANDROID)).toBe(false);
  });
});

describe("instalaConBoton", () => {
  it("sólo los navegadores de base Chrome en Android", () => {
    expect(instalaConBoton("android", "chrome")).toBe(true);
    expect(instalaConBoton("android", "samsung")).toBe(true);
    expect(instalaConBoton("android", "firefox")).toBe(false);
    expect(instalaConBoton("iphone", "chrome")).toBe(false);
  });
});
