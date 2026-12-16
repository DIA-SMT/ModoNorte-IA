import { describe, expect, it } from "vitest";

import { dentroDeOtraApp, plataformaDe } from "./instalacion";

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
