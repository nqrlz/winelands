// Sonnen- und Mondposition (nach den Formeln von SunCalc / Astronomy Answers).
// Genauigkeit ~0,5° – für einen Himmelsverlauf mehr als genug.

const rad = Math.PI / 180;
const dayMs = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const e = rad * 23.4397; // Schiefe der Ekliptik

const toDays = (date) => date.valueOf() / dayMs - 0.5 + J1970 - J2000;

const rightAscension = (l, b) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
const declination = (l, b) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const azimuthRaw = (H, phi, dec) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitude = (H, phi, dec) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const siderealTime = (d, lw) => rad * (280.16 + 360.9856235 * d) - lw;

function sunCoords(d) {
  const M = rad * (357.5291 + 0.98560028 * d);
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + rad * 102.9372 + Math.PI;
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

function moonCoords(d) {
  const L = rad * (218.316 + 13.176396 * d);
  const M = rad * (134.963 + 13.064993 * d);
  const F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M);
  const b = rad * 5.128 * Math.sin(F);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: 385001 - 20905 * Math.cos(M) };
}

const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// SunCalc-Azimut zählt ab Süden nach Westen → Kompass (0° = Nord, 90° = Ost)
const toCompass = (az) => ((az / rad + 180) % 360 + 360) % 360;

/** Sonne: Höhe & Azimut in Grad, Stundenwinkel in rad (<0 vormittags, >0 nachmittags). */
export function sunPosition(date, lat, lon) {
  const lw = rad * -lon, phi = rad * lat, d = toDays(date);
  const c = sunCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  return {
    altitude: altitude(H, phi, c.dec) / rad,
    azimuth: toCompass(azimuthRaw(H, phi, c.dec)),
    hourAngle: wrapPi(H),
  };
}

/** Mond: Höhe & Azimut in Grad, beleuchteter Anteil 0..1. */
export function moonPosition(date, lat, lon) {
  const lw = rad * -lon, phi = rad * lat, d = toDays(date);
  const m = moonCoords(d);
  const H = siderealTime(d, lw) - m.ra;
  const s = sunCoords(d);
  const sdist = 149598000;
  const p = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(p), m.dist - sdist * Math.cos(p));
  return {
    altitude: altitude(H, phi, m.dec) / rad,
    azimuth: toCompass(azimuthRaw(H, phi, m.dec)),
    fraction: (1 + Math.cos(inc)) / 2,
  };
}
