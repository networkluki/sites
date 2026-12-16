// WMO weather interpretation codes as returned by Open-Meteo in `weather_code`.
// The codes and the English wording follow the table in Open-Meteo's forecast API
// documentation (open-meteo.com/en/docs, "WMO Weather interpretation codes"). Pure.

const TEXT = {
  en: {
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
    99: "Thunderstorm with heavy hail",
  },
  sv: {
    0: "Klart",
    1: "Mestadels klart",
    2: "Halvklart",
    3: "Mulet",
    45: "Dimma",
    48: "Dimma med rimfrost",
    51: "Lätt duggregn",
    53: "Måttligt duggregn",
    55: "Tätt duggregn",
    56: "Lätt underkylt duggregn",
    57: "Tätt underkylt duggregn",
    61: "Lätt regn",
    63: "Måttligt regn",
    65: "Kraftigt regn",
    66: "Lätt underkylt regn",
    67: "Kraftigt underkylt regn",
    71: "Lätt snöfall",
    73: "Måttligt snöfall",
    75: "Kraftigt snöfall",
    77: "Kornsnö",
    80: "Lätta regnskurar",
    81: "Måttliga regnskurar",
    82: "Kraftiga regnskurar",
    85: "Lätta snöbyar",
    86: "Kraftiga snöbyar",
    95: "Åska",
    96: "Åska med lätt hagel",
    99: "Åska med kraftigt hagel",
  },
};

export const WMO_CODES = Object.freeze(Object.keys(TEXT.en).map(Number));

/** WMO present-weather codes are 0 ... 99. */
export function isWmoCode(value) {
  return Number.isInteger(value) && value >= 0 && value <= 99;
}

export function describeWeather(code, lang) {
  const table = TEXT[lang] ?? TEXT.en;
  if (Object.hasOwn(table, code)) return table[code];
  if (isWmoCode(code)) return lang === "sv" ? `Okänt väder (kod ${code})` : `Unknown conditions (code ${code})`;
  return lang === "sv" ? "Okänt väder" : "Unknown conditions";
}

const KINDS = [
  [[0, 1], "clear"],
  [[2], "partly"],
  [[3], "cloud"],
  [[45, 48], "fog"],
  [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], "rain"],
  [[71, 73, 75, 77, 85, 86], "snow"],
  [[95, 96, 99], "thunder"],
];

/** Icon family of a code; clear and partly cloudy skies show a moon at night. */
export function iconKind(code, isDay = true) {
  const found = KINDS.find(([codes]) => codes.includes(code));
  const kind = found ? found[1] : "unknown";
  if (!isDay && kind === "clear") return "night";
  if (!isDay && kind === "partly") return "partly-night";
  return kind;
}
