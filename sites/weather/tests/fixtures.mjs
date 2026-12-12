// Test fixtures shaped like Open-Meteo responses. The numbers are made up for
// the tests; only the structure follows the API documentation.

export const PLACES = {
  lisbon: { id: 1001, name: "Lisbon", latitude: 38.7167, longitude: -9.1333, elevation: 45, feature_code: "PPLC", country_code: "PT", admin1: "Lisbon", timezone: "Europe/Lisbon", population: 500000, country: "Portugal" },
  porto: { id: 1002, name: "Porto", latitude: 41.1496, longitude: -8.611, feature_code: "PPLA", country_code: "PT", admin1: "Porto", timezone: "Europe/Lisbon", country: "Portugal" },
  springfieldIl: { id: 2001, name: "Springfield", latitude: 39.8017, longitude: -89.6437, country_code: "US", admin1: "Illinois", timezone: "America/Chicago", country: "United States" },
  springfieldMo: { id: 2002, name: "Springfield", latitude: 37.2153, longitude: -93.2982, country_code: "US", admin1: "Missouri", timezone: "America/Chicago", country: "United States" },
  springfieldMa: { id: 2003, name: "Springfield", latitude: 42.1015, longitude: -72.5898, country_code: "US", admin1: "Massachusetts", timezone: "America/New_York", country: "United States" },
};

export function geocodingResponse(results) {
  return results === undefined ? { generationtime_ms: 0.5 } : { results, generationtime_ms: 0.5 };
}

function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const pad = (n) => String(n).padStart(2, "0");

// A full 7-day forecast. `current.time` is 14:15 on the first day.
export function forecastResponse({ latitude = 38.72, longitude = -9.14, timezone = "Europe/Lisbon", abbreviation = "WET", offset = 0, start = "2026-12-12" } = {}) {
  const time = [];
  const temperature = [];
  const precipitation = [];
  const probability = [];
  const code = [];
  for (let day = 0; day < 7; day += 1) {
    const date = addDays(start, day);
    for (let h = 0; h < 24; h += 1) {
      time.push(`${date}T${pad(h)}:00`);
      temperature.push(Math.round((11 + 5 * Math.sin(((h - 9) / 24) * 2 * Math.PI) - day * 0.5) * 10) / 10);
      const wet = day === 0 && h >= 17 && h <= 19;
      precipitation.push(wet ? [0.4, 1.2, 0.3][h - 17] : 0);
      probability.push(wet ? [40, 70, 35][h - 17] : 5);
      code.push(wet ? 61 : h < 7 || h > 20 ? 0 : 2);
    }
  }
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return {
    latitude,
    longitude,
    generationtime_ms: 0.4,
    utc_offset_seconds: offset,
    timezone,
    timezone_abbreviation: abbreviation,
    elevation: 40,
    current_units: { time: "iso8601", interval: "seconds", temperature_2m: "°C", relative_humidity_2m: "%", apparent_temperature: "°C", is_day: "", precipitation: "mm", weather_code: "wmo code", wind_speed_10m: "km/h", wind_direction_10m: "°" },
    current: {
      time: `${start}T14:15`,
      interval: 900,
      temperature_2m: 15.4,
      relative_humidity_2m: 72,
      apparent_temperature: 14.1,
      is_day: 1,
      precipitation: 0,
      weather_code: 2,
      wind_speed_10m: 18,
      wind_direction_10m: 315,
    },
    hourly_units: { time: "iso8601", temperature_2m: "°C", precipitation_probability: "%", precipitation: "mm", weather_code: "wmo code" },
    hourly: { time, temperature_2m: temperature, precipitation_probability: probability, precipitation, weather_code: code },
    daily_units: { time: "iso8601", weather_code: "wmo code", temperature_2m_max: "°C", temperature_2m_min: "°C", precipitation_sum: "mm", precipitation_probability_max: "%", sunrise: "iso8601", sunset: "iso8601" },
    daily: {
      time: days,
      weather_code: [61, 3, 0, 80, 71, 95, 45],
      temperature_2m_max: [16.1, 15.2, 14.8, 13.9, 12.5, 12.2, 11.9],
      temperature_2m_min: [6.2, 5.9, 4.8, 3.9, -1.4, 2.2, 1.9],
      precipitation_sum: [1.9, 0, 0, 4.2, 6.5, 12.3, 0.1],
      precipitation_probability_max: [70, 10, 0, 65, 80, 90, 15],
      sunrise: days.map((d) => `${d}T07:45`),
      sunset: days.map((d) => `${d}T17:18`),
    },
  };
}
