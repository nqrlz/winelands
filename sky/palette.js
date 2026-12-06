// ─────────────────────────────────────────────────────────────────────────────
//  DESIGN-SCHNITTSTELLE: Hier wird der Look eingestellt.
//
//  Jede Zeile ist ein Stützpunkt bei einer Sonnenhöhe (Grad über dem Horizont).
//  Zwischen den Stützpunkten wird stufenlos in OKLCH interpoliert.
//
//    alt      Sonnenhöhe in Grad (−18 = astronomische Nacht, 0 = Sonnenauf-/-untergang)
//    zenith   Farbe oben am Bildschirm
//    horizon  Farbe unten am Bildschirm
//    glow     Farbe des Lichtscheins um die Sonne
//    glowA    Deckkraft des Lichtscheins (0..1)
//
//  MORNING gilt bei steigender Sonne, EVENING bei sinkender – dazwischen wird
//  weich überblendet. Oberhalb ~12° sind beide gleich.
// ─────────────────────────────────────────────────────────────────────────────

const NIGHT = { alt: -18, zenith: '#04060d', horizon: '#0a0f1f', glow: '#1a2040', glowA: 0 };
const DAY = [
  { alt: 12, zenith: '#3b78c4', horizon: '#a6c9e6', glow: '#fff2d6', glowA: 0.5 },
  { alt: 30, zenith: '#2d6fc0', horizon: '#9ac6ee', glow: '#ffffff', glowA: 0.42 },
  { alt: 60, zenith: '#2667b8', horizon: '#a4cff4', glow: '#ffffff', glowA: 0.38 },
];

export const MORNING = [
  NIGHT,
  { alt: -12, zenith: '#070b1c', horizon: '#121a3a', glow: '#2a3060', glowA: 0.15 },
  { alt: -8, zenith: '#0d1736', horizon: '#2e3668', glow: '#6a5a92', glowA: 0.3 },
  { alt: -4, zenith: '#1d2c5c', horizon: '#8c6c9c', glow: '#f0a2aa', glowA: 0.45 },
  { alt: -1, zenith: '#33497e', horizon: '#e6a2a2', glow: '#ffc2a2', glowA: 0.7 },
  { alt: 2, zenith: '#4a6aa6', horizon: '#f4c6a2', glow: '#ffe0b8', glowA: 0.8 },
  { alt: 6, zenith: '#5384c4', horizon: '#eed8bc', glow: '#fff0d0', glowA: 0.65 },
  ...DAY,
];

export const EVENING = [
  NIGHT,
  { alt: -12, zenith: '#070b1c', horizon: '#161b38', glow: '#2e2c58', glowA: 0.15 },
  { alt: -8, zenith: '#0c1430', horizon: '#2c2f5e', glow: '#6a4a7a', glowA: 0.3 },
  { alt: -4, zenith: '#1a2550', horizon: '#704f7d', glow: '#e07a5f', glowA: 0.55 },
  { alt: -1, zenith: '#2c3d72', horizon: '#dc7658', glow: '#ff9450', glowA: 0.8 },
  { alt: 2, zenith: '#3f5d9a', horizon: '#f4a060', glow: '#ffbc72', glowA: 0.88 },
  { alt: 6, zenith: '#4a76b8', horizon: '#f4c088', glow: '#ffdca0', glowA: 0.72 },
  ...DAY,
];

// Mondschein (nur nachts sichtbar, skaliert mit Mondphase)
export const MOON = { color: '#c8d4f0', maxA: 0.32 };
