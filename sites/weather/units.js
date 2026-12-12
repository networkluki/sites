// Unit conversion and display formatting. Pure: no DOM, no storage.
// The page always requests metric values (°C, km/h, mm) and converts here.

export const TEMP_UNITS = Object.freeze({ c: "°C", f: "°F" });
export const WIND_UNITS = Object.freeze({ kmh: "km/h", ms: "m/s", mph: "mph" });
export const DEFAULT_UNITS = Object.freeze({ temp: "c", wind: "kmh" });

const KM_PER_MILE = 1.609344; // international mile, exact
const MINUS = "\u2212";

export function convertTemp(celsius, unit) {
  return unit === "f" ? (celsius * 9) / 5 + 32 : celsius;
}

export function convertWind(kmh, unit) {
  if (unit === "ms") return kmh / 3.6;
  if (unit === "mph") return kmh / KM_PER_MILE;
  return kmh;
}

function signed(text) {
  return text.startsWith("-") ? MINUS + text.slice(1) : text;
}

// Rounds to whole degrees; never shows "-0".
export function roundTemp(celsius, unit) {
  const value = Math.round(convertTemp(celsius, unit));
  return Object.is(value, -0) ? 0 : value;
}

export function formatTemp(celsius, unit, { withUnit = true } = {}) {
  if (!Number.isFinite(celsius)) return "–";
  const text = signed(String(roundTemp(celsius, unit)));
  return withUnit ? `${text} ${TEMP_UNITS[unit] ?? TEMP_UNITS.c}` : `${text}°`;
}

export function formatWind(kmh, unit) {
  if (!Number.isFinite(kmh)) return "–";
  const value = convertWind(kmh, unit);
  const text = unit === "ms" && value < 10 ? value.toFixed(1) : String(Math.round(value));
  return `${text} ${WIND_UNITS[unit] ?? WIND_UNITS.kmh}`;
}

export function formatPrecip(mm) {
  if (!Number.isFinite(mm)) return "–";
  if (mm < 0.05) return "0 mm";
  return mm < 10 ? `${mm.toFixed(1)} mm` : `${Math.round(mm)} mm`;
}

export function formatPercent(value) {
  return Number.isFinite(value) ? `${Math.round(value)}%` : "–";
}

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const POINT_NAMES = {
  N: "north",
  NNE: "north-northeast",
  NE: "northeast",
  ENE: "east-northeast",
  E: "east",
  ESE: "east-southeast",
  SE: "southeast",
  SSE: "south-southeast",
  S: "south",
  SSW: "south-southwest",
  SW: "southwest",
  WSW: "west-southwest",
  W: "west",
  WNW: "west-northwest",
  NW: "northwest",
  NNW: "north-northwest",
};

// 16-point compass abbreviation for a direction in degrees (0 = north, clockwise).
export function compass(degrees) {
  if (!Number.isFinite(degrees)) return "";
  const normalised = ((degrees % 360) + 360) % 360;
  return POINTS[Math.round(normalised / 22.5) % 16];
}

export function compassName(degrees) {
  return POINT_NAMES[compass(degrees)] ?? "";
}

// "2026-12-12T14:05" -> "14:05". Expects a validated local timestamp.
export function clockOf(localTimestamp) {
  return typeof localTimestamp === "string" ? localTimestamp.slice(11, 16) : "–";
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-12-12" -> "Sat 12 Dec" (calendar arithmetic only, no time zones involved).
export function formatDay(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday} ${d} ${MONTHS[m - 1]}`;
}

export function formatCoords(latitude, longitude) {
  const lat = `${Math.abs(latitude).toFixed(2)}° ${latitude >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(longitude).toFixed(2)}° ${longitude >= 0 ? "E" : "W"}`;
  return `${lat}, ${lon}`;
}

export function placeArea(place) {
  return [place.admin1, place.country].filter((part) => part && part !== place.name).join(", ");
}

const pad = (n) => String(n).padStart(2, "0");

// Current wall-clock time at the place. Uses the IANA zone when the browser
// knows it, otherwise the fixed UTC offset from the response.
export function localTimeAt(timeZone, offsetSeconds, now = new Date()) {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(now);
      const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
      return `${get("weekday")} ${get("hour")}:${get("minute")}`;
    } catch {
      // Unknown zone: fall through to the offset.
    }
  }
  const shifted = new Date(now.getTime() + offsetSeconds * 1000);
  return `${WEEKDAYS[shifted.getUTCDay()]} ${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}

export function formatOffset(offsetSeconds) {
  const sign = offsetSeconds < 0 ? MINUS : "+";
  const total = Math.abs(Math.round(offsetSeconds / 60));
  return `UTC${sign}${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
