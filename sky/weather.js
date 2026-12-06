// Wetter von Open-Meteo (kein API-Key, CORS erlaubt), 15 min Cache in localStorage.
// Liefert normierte Faktoren 0..1, mit denen der Himmelszustand moduliert wird.

const CACHE_KEY = 'sky-weather-v1';
const MAX_AGE = 15 * 60 * 1000;

/** WMO-Wettercode + Messwerte → Faktoren */
export function toFactors({ cloud_cover = 0, precipitation = 0, weather_code = 0, visibility = 20000 }) {
  const code = weather_code;
  const isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const isStorm = code >= 95;
  const isRainCode = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  const fogByCode = code === 45 || code === 48 ? 0.8 : 0;
  const fogByVis = visibility < 5000 ? Math.min(1, (5000 - visibility) / 4000) : 0;
  const precip = Math.max(Math.min(1, precipitation / 2), isRainCode || isSnow || isStorm ? 0.35 : 0);
  return {
    cloud: Math.min(1, cloud_cover / 100),
    precip,
    fog: Math.max(fogByCode, fogByVis),
    snow: isSnow ? 1 : 0,
    storm: isStorm ? 1 : 0,
    code,
  };
}

export const PRESETS = {
  klar: { cloud_cover: 0, weather_code: 0 },
  heiter: { cloud_cover: 35, weather_code: 2 },
  bedeckt: { cloud_cover: 100, weather_code: 3 },
  regen: { cloud_cover: 100, precipitation: 2.5, weather_code: 63 },
  schnee: { cloud_cover: 100, precipitation: 1, weather_code: 73 },
  nebel: { cloud_cover: 90, weather_code: 45, visibility: 300 },
  gewitter: { cloud_cover: 100, precipitation: 6, weather_code: 95 },
};

export const CLEAR = toFactors(PRESETS.klar);

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (c && Date.now() - c.t < MAX_AGE) return c.data;
  } catch {}
  return null;
}

function writeCache(data) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), data })); } catch {}
}

/** Holt aktuelles Wetter. Gibt { raw, factors, source } zurück; bei Fehler klarer Himmel. */
export async function fetchWeather(lat, lon) {
  const cached = readCache();
  if (cached) return { raw: cached, factors: toFactors(cached), source: 'cache' };
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=cloud_cover,precipitation,weather_code,visibility&timezone=UTC';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const raw = (await res.json()).current;
    writeCache(raw);
    return { raw, factors: toFactors(raw), source: 'open-meteo' };
  } catch (err) {
    console.warn('[sky] Wetter nicht verfügbar, nehme klaren Himmel an:', err);
    return { raw: null, factors: CLEAR, source: 'fallback' };
  }
}
