import { createSky } from './sky/sky.js';
import { PRESETS } from './sky/weather.js';
import { css } from './sky/color.js';

const sky = createSky();
const $ = (id) => document.getElementById(id);
const TZ = 'Europe/Berlin';

// ── Zeit in Würzburger Ortszeit ↔ Date ───────────────────────────────────
const fmtParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function berlinParts(date) {
  const p = Object.fromEntries(fmtParts.formatToParts(date).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, min: +p.hour * 60 + +p.minute };
}
function fromBerlin(y, m, d, min) {
  const target = Date.UTC(y, m - 1, d, 0, min);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const p = berlinParts(new Date(guess));
    guess += target - Date.UTC(p.y, p.m - 1, p.d, 0, p.min);
  }
  return new Date(guess);
}
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

// ── Steuerung ────────────────────────────────────────────────────────────
const now = berlinParts(new Date());
$('date').value = `${now.y}-${pad(now.m)}-${pad(now.d)}`;
$('time').value = now.min;

function applyManualTime() {
  const [y, m, d] = $('date').value.split('-').map(Number);
  sky.setTime(fromBerlin(y, m, d, +$('time').value));
}
function setLive(on) {
  $('live').checked = on;
  if (on) { stopPlay(); sky.setTime(null); } else applyManualTime();
}

$('live').addEventListener('change', (e) => setLive(e.target.checked));
$('date').addEventListener('change', () => setLive(false));
$('time').addEventListener('input', () => { sky.setInstant(true); setLive(false); });
$('time').addEventListener('change', () => sky.setInstant(false));

let raf = null;
function stopPlay() { if (raf) cancelAnimationFrame(raf); raf = null; $('play').textContent = '▶︎ Tag'; sky.setInstant(false); }
$('play').addEventListener('click', () => {
  if (raf) return stopPlay();
  setLive(false);
  sky.setInstant(true);
  $('play').textContent = '■ Stopp';
  // zeitbasiert statt pro Frame: 1 Tag = 24 s (60 Minuten pro Sekunde)
  let last = performance.now(), acc = +$('time').value;
  const step = (now) => {
    acc = (acc + ((now - last) / 1000) * 60) % 1440;
    last = now;
    $('time').value = Math.floor(acc);
    applyManualTime();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
});

$('weather').addEventListener('change', (e) => sky.setWeather(e.target.value === 'live' ? null : PRESETS[e.target.value]));
$('renderer').addEventListener('change', (e) => sky.setRenderer(e.target.value));
$('legibility').addEventListener('change', (e) => { document.documentElement.dataset.legibility = e.target.value; render(sky.state); });

const toggleDev = () => $('dev').classList.toggle('collapsed');
$('devToggle').addEventListener('click', toggleDev);
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'd' && !e.target.closest('input, select, textarea')) toggleDev();
});

// ── Anzeige ──────────────────────────────────────────────────────────────
const wcag = (r) => `<span class="${r >= 4.5 ? 'ok' : r >= 3 ? '' : 'warn'}">${r.toFixed(2)}:1</span>`;
function render(s) {
  const t = berlinParts(s.date);
  $('clock').textContent = `${pad(t.d)}.${pad(t.m)}. ${hhmm(t.min)}`;
  $('phase').textContent = s.phase;
  if (!$('live').checked) $('timeOut').textContent = hhmm(+$('time').value);
  else { $('timeOut').textContent = hhmm(t.min); $('time').value = t.min; }

  const w = s.weather, blend = document.documentElement.dataset.legibility === 'blend';
  const sw = ['zenith', 'mid', 'horizon', 'glow'].map((k) => `<i title="${k}" style="background:${css({ ...s.colors[k], A: 1 })}"></i>`).join('');
  $('readout').innerHTML = `
    <dt>Sonne</dt><dd>${s.sun.altitude.toFixed(1)}° hoch · Az ${s.sun.azimuth.toFixed(0)}° · ${s.sun.rising ? 'steigend' : 'sinkend'}</dd>
    <dt>Phase</dt><dd>${s.phase} · Abend-Anteil ${(s.eveningWeight * 100).toFixed(0)} %</dd>
    <dt>Mond</dt><dd>${s.moon.altitude.toFixed(1)}° · ${(s.moon.fraction * 100).toFixed(0)} % beleuchtet</dd>
    <dt>Wetter</dt><dd>${s.weatherSource} · Wolken ${(w.cloud * 100).toFixed(0)} % · Niederschl. ${(w.precip * 100).toFixed(0)} % · Nebel ${(w.fog * 100).toFixed(0)} % · WMO ${w.code}</dd>
    <dt>Farben</dt><dd class="swatches">${sw}</dd>
    <dt>Glow</dt><dd>Deckkraft ${(s.colors.glow.A * 100).toFixed(0)} % · ${s.glowSize.w.toFixed(0)}×${s.glowSize.h.toFixed(0)} vmax</dd>
    <dt>Kontrast</dt><dd>${blend ? `blend (schlechtester Bereich) ${wcag(s.blendContrast)}` : textContrast()}</dd>`;
}
// schlechtestes sichtbares Text-Element (große Schrift ≥ 3:1, normale ≥ 4,5:1)
function textContrast() {
  const rep = sky.textReport;
  if (!rep.length) return '–';
  const w = rep.reduce((a, b) => (b.ratio / b.need < a.ratio / a.need ? b : a));
  const tag = w.el.tagName.toLowerCase() + (w.el.className ? '.' + w.el.className : '');
  const cls = w.ratio >= w.need ? 'ok' : 'warn';
  return `pro Element · knappstes: ${tag} <span class="${cls}">${w.ratio.toFixed(2)}:1</span> (braucht ${w.need}:1)`;
}
sky.onUpdate(render);
