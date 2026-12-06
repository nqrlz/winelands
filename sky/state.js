// Himmelszustand: aus Zeitpunkt + Ort + Wetterfaktoren → Farben, Positionen, Textfarbe.
// Rein rechnerisch, kennt weder DOM noch Renderer.

import { sunPosition, moonPosition } from './astro.js';
import { hexToOklch, mix, oklchToRgb, contrast } from './color.js';
import { MORNING, EVENING, MOON } from './palette.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (t) => t * t * (3 - 2 * t);

// Paletten einmalig nach OKLCH umrechnen
const prep = (table) => table.map((s) => ({
  alt: s.alt,
  zenith: hexToOklch(s.zenith),
  horizon: hexToOklch(s.horizon),
  glow: hexToOklch(s.glow, s.glowA),
}));
const TABLES = { morning: prep(MORNING), evening: prep(EVENING) };
const MOON_COLOR = hexToOklch(MOON.color);

function sample(table, alt) {
  if (alt <= table[0].alt) return table[0];
  const last = table[table.length - 1];
  if (alt >= last.alt) return last;
  let i = 0;
  while (alt > table[i + 1].alt) i++;
  const a = table[i], b = table[i + 1];
  const t = smooth((alt - a.alt) / (b.alt - a.alt));
  return { zenith: mix(a.zenith, b.zenith, t), horizon: mix(a.horizon, b.horizon, t), glow: mix(a.glow, b.glow, t) };
}

export function phaseName(alt) {
  if (alt < -18) return 'Nacht';
  if (alt < -12) return 'Astronomische Dämmerung';
  if (alt < -6) return 'Nautische Dämmerung';
  if (alt < -4) return 'Blaue Stunde';
  if (alt < 6) return 'Goldene Stunde';
  return 'Tag';
}

// Azimut/Höhe → Bildschirmposition. Blick nach Süden: Osten links, Westen rechts.
const toScreenX = (az) => clamp(50 + ((az - 180) / 180) * 70, -12, 112);
const toScreenY = (alt) => clamp(88 - alt * 1.5, -10, 118);

function applyWeather(c, w, Lmean) {
  const out = { ...c };
  // Bewölkung & Nebel: entsättigen und Helligkeit zusammenziehen (flacher, grauer)
  out.C *= 1 - clamp(0.82 * w.cloud ** 1.2 + 0.5 * w.fog);
  out.L += (Lmean - out.L) * clamp(0.45 * w.cloud + 0.7 * w.fog);
  // Niederschlag & Gewitter: abdunkeln
  out.L *= 1 - 0.2 * w.precip - 0.25 * w.storm;
  // Schnee: leicht aufhellen, kühler Ton
  if (w.snow) { out.L += (1 - out.L) * 0.08; out.H = out.C < 0.03 ? 250 : out.H; }
  return out;
}

export const WHITE = [1, 1, 1], INK = [0.07, 0.08, 0.12];

// Radiales Glow-Profil wie in sky.css: 0 → volle Deckkraft, 35 % → 45 %, 100 % → 0
function glowFalloff(d) {
  if (d >= 1) return 0;
  return d < 0.35 ? 1 - (d / 0.35) * 0.55 : 0.45 * (1 - (d - 0.35) / 0.65);
}

/**
 * Ungefähre Himmelsfarbe an einer Bildschirmstelle (Bruchteile 0..1 der Viewport-Breite/-Höhe),
 * so wie Renderer A/B sie zeichnen. Liefert sRGB 0..1.
 */
export function sampleAt(s, fx, fy, vw, vh, { glow = true } = {}) {
  const c = s.colors;
  let base = fy < 0.55 ? mix(c.zenith, c.mid, fy / 0.55) : mix(c.mid, c.horizon, (fy - 0.55) / 0.45);
  if (glow) {
    const vmax = Math.max(vw, vh) / 100;
    const add = (col, cx, cy, rw, rh) => {
      const dx = ((fx - cx / 100) * vw) / (rw * vmax);
      const dy = ((fy - cy / 100) * vh) / (rh * vmax);
      const a = col.A * glowFalloff(Math.hypot(dx, dy));
      if (a > 0.001) base = mix(base, { ...col, A: 1 }, a);
    };
    add(c.glow, s.sun.x, s.sun.y, s.glowSize.w, s.glowSize.h);
    add(c.moonGlow, s.moon.x, s.moon.y, 28, 28);
  }
  return oklchToRgb(base);
}

/**
 * @param {Date} date
 * @param {{lat:number, lon:number}} loc
 * @param {object} w  Wetterfaktoren aus weather.js
 */
export function computeSky(date, loc, w) {
  const sun = sunPosition(date, loc.lat, loc.lon);
  const moon = moonPosition(date, loc.lat, loc.lon);

  // Morgen/Abend weich überblenden über den Stundenwinkel (nachmittags > 0)
  const eveningWeight = clamp(0.5 + 0.75 * Math.sin(sun.hourAngle));
  const m = sample(TABLES.morning, sun.altitude);
  const e = sample(TABLES.evening, sun.altitude);
  let zenith = mix(m.zenith, e.zenith, eveningWeight);
  let horizon = mix(m.horizon, e.horizon, eveningWeight);
  let glow = mix(m.glow, e.glow, eveningWeight);

  const Lmean = (zenith.L + horizon.L) / 2;
  zenith = applyWeather(zenith, w, Lmean);
  horizon = applyWeather(horizon, w, Lmean + 0.04);
  glow = applyWeather(glow, { ...w, cloud: w.cloud * 0.6 }, Lmean + 0.1);
  glow.A *= (1 - 0.82 * w.cloud) * (1 - 0.6 * w.fog) * (1 - 0.5 * w.precip);
  const mid = mix(zenith, horizon, 0.55);

  // Lichtschein: nah am Horizont breit und flach, hoch oben runder
  const k = clamp(sun.altitude / 40);
  const spread = 1 + 0.7 * w.cloud + 0.8 * w.fog;
  const glowSize = { w: (60 + 25 * (1 - k)) * spread, h: (32 + 16 * k) * spread };

  // Mondschein: nur wenn Sonne deutlich unter dem Horizont und Mond darüber
  const night = clamp((-sun.altitude - 4) / 8);
  const moonUp = clamp((moon.altitude + 2) / 8);
  const moonGlow = { ...MOON_COLOR, A: MOON.maxA * moon.fraction * night * moonUp * (1 - 0.8 * w.cloud) * (1 - 0.6 * w.fog) };

  // Textfarbe: die Variante mit dem besten schlechtesten Kontrast über Zenit/Mitte/Horizont
  const bands = [zenith, mid, horizon].map(oklchToRgb);
  const worst = (fg) => Math.min(...bands.map((b) => contrast(fg, b)));
  const lightC = worst(WHITE), darkC = worst(INK);
  const fg = lightC >= darkC ? 'light' : 'dark';

  return {
    date,
    sun: { ...sun, rising: sun.hourAngle < 0, x: toScreenX(sun.azimuth), y: toScreenY(sun.altitude) },
    moon: { ...moon, x: toScreenX(moon.azimuth), y: toScreenY(moon.altitude) },
    phase: phaseName(sun.altitude),
    eveningWeight,
    weather: w,
    colors: { zenith, mid, horizon, glow, moonGlow },
    glowSize,
    fg,
    contrast: { light: lightC, dark: darkC, chosen: Math.max(lightC, darkC) },
    // für den mix-blend-mode-Vergleich: weißer Text mit "difference" ergibt 1 − Hintergrund
    blendContrast: Math.min(...bands.map((b) => contrast(b.map((c) => 1 - c), b))),
  };
}
