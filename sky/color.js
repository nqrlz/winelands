// Farbmathematik: Hex ↔ OKLCH, Interpolation in OKLCH, WCAG-Kontrast.
// Farben werden intern als { L: 0..1, C: 0..~0.37, H: 0..360, A: 0..1 } geführt.

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLin = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function hexToOklch(hex, A = 1) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  const r = toLin(((n >> 16) & 255) / 255), g = toLin(((n >> 8) & 255) / 255), b = toLin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(a, bb), H: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360, A };
}

/** OKLCH → sRGB (0..1, auf Gamut geclippt) */
export function oklchToRgb({ L, C, H }) {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => clamp01(fromLin(c)));
}

/**
 * Interpolation in OKLCH, Farbton auf kürzestem Weg; unbunte Farben übernehmen den Ton der anderen.
 * Liegen die Farbtöne weit auseinander (z. B. Pfirsich → Himmelblau), würde der Weg durch Grün
 * führen (und auch eine Gerade in OKLab landet bei Blau→Gelb in grünlichem Grau). Dann läuft die
 * Mischung über Neutral: Sättigung der ersten Farbe fällt auf 0, danach steigt die der zweiten.
 */
export function mix(c1, c2, t) {
  let h1 = c1.H, h2 = c2.H;
  if (c1.C < 0.015) h1 = h2;
  if (c2.C < 0.015) h2 = h1;
  const dh = ((h2 - h1 + 540) % 360) - 180;
  if (Math.abs(dh) > 100) {
    const first = t < 0.5;
    return {
      L: c1.L + (c2.L - c1.L) * t,
      C: first ? c1.C * (1 - 2 * t) : c2.C * (2 * t - 1),
      H: first ? h1 : h2,
      A: c1.A + (c2.A - c1.A) * t,
    };
  }
  return {
    L: c1.L + (c2.L - c1.L) * t,
    C: c1.C + (c2.C - c1.C) * t,
    H: (h1 + dh * t + 360) % 360,
    A: c1.A + (c2.A - c1.A) * t,
  };
}

export const css = ({ L, C, H, A }) =>
  `oklch(${(L * 100).toFixed(2)}% ${C.toFixed(4)} ${H.toFixed(1)} / ${A.toFixed(3)})`;

const luminance = ([r, g, b]) => 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);

/** WCAG-Kontrastverhältnis zweier sRGB-Farben (0..1) */
export function contrast(rgb1, rgb2) {
  const a = luminance(rgb1), b = luminance(rgb2);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
