// Calendar and time-zone arithmetic. Pure: every function takes the instant (a Date or
// epoch milliseconds) and the IANA time zone it needs, so the tests can pin both.
//
// ISO 8601 weeks: weeks start on Monday and week 1 is the week that contains the year's
// first Thursday (equivalently, 4 January). A date's ISO week-year can differ from its
// calendar year around New Year.

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const formatters = new Map();

function partsFormatter(timeZone) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** True when the runtime knows this IANA time zone name. */
export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== "string" || timeZone.length === 0 || timeZone.length > 64) return false;
  try {
    partsFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The browser's own time zone, or UTC when it cannot be read. */
export function localTimeZone() {
  try {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(zone) ? zone : "UTC";
  } catch {
    return "UTC";
  }
}

/** Wall-clock fields of an instant in a time zone. weekday: 1 = Monday ... 7 = Sunday. */
export function zonedParts(instant, timeZone) {
  const ms = typeof instant === "number" ? instant : instant.getTime();
  const fields = {};
  for (const part of partsFormatter(timeZone).formatToParts(new Date(ms))) {
    if (part.type !== "literal") fields[part.type] = Number(part.value);
  }
  const hour = fields.hour === 24 ? 0 : fields.hour;
  const { year, month, day } = fields;
  return { year, month, day, hour, minute: fields.minute, second: fields.second, weekday: isoWeekday(year, month, day) };
}

/** Offset of a time zone from UTC at an instant, in minutes (east of UTC is positive). */
export function offsetMinutes(instant, timeZone) {
  const ms = typeof instant === "number" ? instant : instant.getTime();
  const p = zonedParts(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const whole = Math.floor(ms / 1000) * 1000;
  return Math.round((asUtc - whole) / MINUTE_MS);
}

/** ISO weekday of a calendar date, 1 = Monday ... 7 = Sunday. */
export function isoWeekday(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return d === 0 ? 7 : d;
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year) {
  return isLeapYear(year) ? 366 : 365;
}

/** Day of the year, 1 ... 365 (or 366). */
export function dayOfYear(year, month, day) {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / DAY_MS) + 1;
}

/** ISO 8601 week number and week-year of a calendar date. */
export function isoWeek(year, month, day) {
  // The Thursday of this date's week decides the week-year.
  const thursday = new Date(Date.UTC(year, month - 1, day + 4 - isoWeekday(year, month, day)));
  const weekYear = thursday.getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(weekYear, 0, 1)) / DAY_MS / 7) + 1;
  return { week, weekYear };
}

/** Number of ISO weeks in a week-year: 53 when 28 December falls in week 53. */
export function weeksInYear(year) {
  return isoWeek(year, 12, 28).week;
}

/** "YYYY-MM-DD" of wall-clock parts. */
export function dateKey(p) {
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Whole calendar days from date b to date a (a - b), from wall-clock parts. */
export function dayDiff(a, b) {
  return Math.round((Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / DAY_MS);
}

/**
 * Everything the clock widget shows about "now" in one zone.
 * Returns { parts, week, weekYear, dayOfYear, daysInYear, offset }.
 */
export function describeNow(instant, timeZone) {
  const parts = zonedParts(instant, timeZone);
  const { week, weekYear } = isoWeek(parts.year, parts.month, parts.day);
  return {
    parts,
    week,
    weekYear,
    dayOfYear: dayOfYear(parts.year, parts.month, parts.day),
    daysInYear: daysInYear(parts.year),
    offset: offsetMinutes(instant, timeZone),
  };
}

/**
 * A city's clock relative to the viewer's zone: wall-clock parts there, the difference in
 * UTC offsets (minutes, positive when the city is ahead) and the calendar-day shift
 * (+1 when it is already tomorrow there, -1 when it is still yesterday).
 */
export function worldClock(instant, cityZone, localZone) {
  const there = zonedParts(instant, cityZone);
  const here = zonedParts(instant, localZone);
  return {
    parts: there,
    diffMinutes: offsetMinutes(instant, cityZone) - offsetMinutes(instant, localZone),
    dayShift: dayDiff(there, here),
  };
}

/** Rough day/night guess from the local hour (06:00-17:59 counts as day). */
export function isDaytimeHour(hour) {
  return hour >= 6 && hour < 18;
}

const MINUS = "−";

/** "UTC+05:30", "UTC−03:00", "UTC+00:00". */
export function formatUtcOffset(minutes) {
  const sign = minutes < 0 ? MINUS : "+";
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** Difference from local time: "+9 h", "−4:30 h", "+5:45 h", "±0 h". */
export function formatOffsetDiff(minutes) {
  if (minutes === 0) return "±0 h";
  const sign = minutes < 0 ? MINUS : "+";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""} h`;
}

/** Milliseconds until the next whole second, so a one-second timer stays aligned. */
export function msToNextSecond(nowMs) {
  const rest = 1000 - (((nowMs % 1000) + 1000) % 1000);
  return rest === 0 ? 1000 : rest;
}

/** UTC calendar date of an instant as { yyyy, mm, dd } strings (for dated API paths). */
export function utcDatePath(instant) {
  const d = new Date(typeof instant === "number" ? instant : instant.getTime());
  return {
    yyyy: String(d.getUTCFullYear()).padStart(4, "0"),
    mm: String(d.getUTCMonth() + 1).padStart(2, "0"),
    dd: String(d.getUTCDate()).padStart(2, "0"),
  };
}

/**
 * The ISO weeks (Monday to Sunday) that cover a month, for a calendar with week numbers:
 * [{ week, weekYear, days: [{ year, month, day, inMonth }] x 7 }].
 */
export function monthWeeks(year, month) {
  const firstWeekday = isoWeekday(year, month, 1);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks = [];
  for (let start = 1 - (firstWeekday - 1); start <= lastDay; start += 7) {
    const days = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(Date.UTC(year, month - 1, start + i));
      days.push({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), inMonth: d.getUTCMonth() + 1 === month });
    }
    const { week, weekYear } = isoWeek(days[0].year, days[0].month, days[0].day);
    weeks.push({ week, weekYear, days });
  }
  return weeks;
}
