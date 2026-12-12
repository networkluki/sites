// WMO weather interpretation codes as returned by Open-Meteo in `weather_code`.
// Descriptions follow the table in Open-Meteo's forecast API documentation
// (open-meteo.com/en/docs, "WMO Weather interpretation codes"). Pure module.

export const WMO_CODES = Object.freeze({
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snowfall",
  73: "Moderate snowfall",
  75: "Heavy snowfall",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  97: "Heavy thunderstorm",
  99: "Thunderstorm with heavy hail",
});

// WMO code tables use 0..99 for present weather.
export function isWmoCode(value) {
  return Number.isInteger(value) && value >= 0 && value <= 99;
}

export function describeWeather(code) {
  if (Object.hasOwn(WMO_CODES, code)) return WMO_CODES[code];
  return isWmoCode(code) ? `Unknown conditions (code ${code})` : "Unknown conditions";
}

const KINDS = [
  [[0], "clear"],
  [[1], "mostly-clear"],
  [[2], "partly-cloudy"],
  [[3], "overcast"],
  [[45, 48], "fog"],
  [[51, 53, 55], "drizzle"],
  [[56, 57, 66, 67], "freezing"],
  [[61, 63, 65], "rain"],
  [[71, 73, 75, 77], "snow"],
  [[80, 81, 82], "showers"],
  [[85, 86], "snow-showers"],
  [[95, 96, 97, 99], "thunder"],
];

// Icon family for a code. Sun-based icons switch to a moon at night.
export function iconKind(code, isDay = true) {
  const found = KINDS.find(([codes]) => codes.includes(code));
  const kind = found ? found[1] : "unknown";
  const hasSun = kind === "clear" || kind === "mostly-clear" || kind === "partly-cloudy" || kind === "showers";
  return { kind, night: hasSun && !isDay };
}
