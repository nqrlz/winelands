// Öffentliche API des Hintergrundsystems.
//
//   import { createSky } from './sky/sky.js';
//   const sky = createSky();             // Würzburg, Renderer "glow", Live-Wetter
//
// Setzt CSS-Variablen auf <html> (--sky-*, --glass-*, --sun-*, …) und
// fügt ein <div class="sky"> als festen Hintergrund ein. sky.css muss geladen sein.

import { computeSky, sampleAt, WHITE, INK } from './state.js';
import { css, contrast } from './color.js';
import { fetchWeather, toFactors, CLEAR } from './weather.js';

export const WUERZBURG = { lat: 49.7913, lon: 9.9534 };
export const RENDERERS = ['linear', 'glow', 'mesh'];

const FG = { light: '#ffffff', dark: 'oklch(18% 0.02 260)' };
const HALO = { light: 'oklch(15% 0.03 260 / 0.55)', dark: 'oklch(100% 0 0 / 0.6)' };
// Stichproben je Element: 3 × 2 Punkte über die Box verteilt
const SAMPLE_X = [0.1, 0.5, 0.9], SAMPLE_Y = [0.25, 0.75];

export function createSky({
  location = WUERZBURG, renderer = 'glow', weather = true,
  root = document.documentElement, textSelector = '[data-sky-text]',
} = {}) {
  const el = document.createElement('div');
  el.className = 'sky';
  el.setAttribute('aria-hidden', 'true');
  el.dataset.renderer = renderer;
  document.body.prepend(el);

  let timeOverride = null;     // Date | null
  let weatherOverride = null;  // Rohwerte (wie Open-Meteo) | null
  let live = { factors: CLEAR, raw: null, source: 'pending' };
  let state = null;
  const listeners = new Set();

  function render() {
    const w = weatherOverride ? toFactors(weatherOverride) : live.factors;
    state = computeSky(timeOverride ?? new Date(), location, w);
    state.weatherSource = weatherOverride ? 'override' : live.source;
    state.weatherRaw = weatherOverride ?? live.raw;
    const c = state.colors, s = root.style;

    s.setProperty('--sky-zenith', css(c.zenith));
    s.setProperty('--sky-mid', css(c.mid));
    s.setProperty('--sky-horizon', css(c.horizon));
    s.setProperty('--sky-glow', css(c.glow));
    s.setProperty('--sky-moon', css(c.moonGlow));
    s.setProperty('--sun-x', `${state.sun.x}%`);
    s.setProperty('--sun-y', `${state.sun.y}%`);
    s.setProperty('--moon-x', `${state.moon.x}%`);
    s.setProperty('--moon-y', `${state.moon.y}%`);
    s.setProperty('--glow-w', `${state.glowSize.w}vmax`);
    s.setProperty('--glow-h', `${state.glowSize.h}vmax`);

    const light = state.fg === 'light';
    const H = c.mid.H.toFixed(0);
    s.setProperty('--sky-fg', light ? '#ffffff' : 'oklch(18% 0.02 260)');
    s.setProperty('--sky-fg-soft', light ? 'oklch(100% 0 0 / 0.78)' : 'oklch(18% 0.02 260 / 0.75)');
    s.setProperty('--glass-bg', light ? `oklch(18% 0.03 ${H} / 0.38)` : `oklch(98% 0.01 ${H} / 0.5)`);
    s.setProperty('--glass-fg', light ? '#ffffff' : 'oklch(18% 0.02 260)');
    s.setProperty('--glass-line', light ? 'oklch(100% 0 0 / 0.16)' : 'oklch(100% 0 0 / 0.55)');
    root.dataset.skyFg = state.fg;
    root.dataset.skyPhase = state.phase;

    updateText();
    listeners.forEach((fn) => fn(state));
  }

  // ── Textfarbe pro Element: nach der Himmelsfarbe genau dort, wo es steht ──
  let textReport = [];
  function updateText() {
    if (!state || !textSelector) return;
    const vw = innerWidth, vh = innerHeight;
    textReport = [];
    for (const t of document.querySelectorAll(textSelector)) {
      const r = t.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh || r.width === 0) continue;
      const bgs = [];
      for (const sx of SAMPLE_X) for (const sy of SAMPLE_Y) {
        const fx = (r.left + r.width * sx) / vw, fy = (r.top + r.height * sy) / vh;
        bgs.push(sampleAt(state, fx, Math.min(1, Math.max(0, fy)), vw, vh, { glow: el.dataset.renderer !== 'linear' }));
      }
      const worst = (fg) => Math.min(...bgs.map((b) => contrast(fg, b)));
      const cl = worst(WHITE), cd = worst(INK);
      const tone = cl >= cd ? 'light' : 'dark';
      const ratio = Math.max(cl, cd);
      // Große Schrift braucht 3:1, normale 4,5:1 (WCAG AA)
      const size = parseFloat(getComputedStyle(t).fontSize);
      const need = size >= 24 ? 3 : 4.5;
      t.style.setProperty('--sky-text', FG[tone]);
      t.style.setProperty('--sky-halo', ratio < need + 1.5 ? HALO[tone] : 'transparent');
      t.dataset.skyTone = tone;
      textReport.push({ el: t, tone, ratio, need });
    }
  }
  let scrollRaf = 0;
  const onScroll = () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; updateText(); listeners.forEach((fn) => fn(state)); });
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);

  async function refreshWeather() {
    if (!weather) return;
    live = await fetchWeather(location.lat, location.lon);
    render();
  }

  render();
  refreshWeather();
  const tick = setInterval(() => { if (!timeOverride) render(); }, 60 * 1000);
  const wtick = setInterval(refreshWeather, 15 * 60 * 1000);

  return {
    el,
    get state() { return state; },
    /** Kontrast je sichtbarem Text-Element: [{ el, tone, ratio, need }] */
    get textReport() { return textReport; },
    onUpdate(fn) { listeners.add(fn); if (state) fn(state); return () => listeners.delete(fn); },
    /** Date für feste Uhrzeit, null für live */
    setTime(date) { timeOverride = date; render(); },
    /** Open-Meteo-artige Rohwerte, z. B. PRESETS.regen, oder null für live */
    setWeather(raw) { weatherOverride = raw; render(); },
    setRenderer(name) { el.dataset.renderer = name; updateText(); },
    /** Übergänge kurz abschalten (z. B. beim Schieben am Zeitregler) */
    setInstant(on) { root.classList.toggle('sky-instant', on); },
    destroy() {
      clearInterval(tick); clearInterval(wtick); el.remove(); listeners.clear();
      removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll);
    },
  };
}
