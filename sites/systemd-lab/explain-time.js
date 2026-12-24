// Says a calendar expression in plain words, in English or Swedish. The list of times comes from timesOfDay(), which the
// tests compare with the runs that calendar.js works out.
import { daysText } from './calendar.js?v=e5c169374e';

const WORDS = {
  en: {
    and: 'and', to: 'to', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    at: (list) => `at ${list}`, everySecond: 'every second', everyMinute: 'every minute', secondStep: (n) => `every ${n} seconds`, seconds: (list) => `at second ${list} of the minute`,
    onHour: 'every hour, on the hour', pastHour: (list) => `every hour at ${list}`, minuteStep: (n) => `every ${n} minutes`, stepFrom: (text, from) => `${text}, starting at ${from}`,
    hourly: (from, to) => `every hour from ${from} to ${to}`, during: (text, hours) => `${text} during the hours ${hours}`, hours: (minute, list) => `at ${minute} in the hours ${list}`,
    everyDay: 'every day', weekday: (list) => `every ${list}`, day: (list) => `on day ${list}`, last: 'on the last day', lastDays: (n) => `on the last ${n} days`, fromEnd: (list) => `on day ${list} counted from the end`,
    ofMonth: 'of every month', inMonths: (list) => `of ${list}`, allOf: (list) => `every day in ${list}`, year: (list) => `in ${list}`, onlyIf: (list) => `but only if that is a ${list}`, or: 'or',
    utc: 'UTC time', zone: (zone) => `by the clock in ${zone}`, onDays: (list, months) => `${list} in ${months}`,
  },
  sv: {
    and: 'och', to: 'till', days: ['måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag', 'söndag'],
    months: ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'],
    at: (list) => `kl. ${list}`, everySecond: 'varje sekund', everyMinute: 'varje minut', secondStep: (n) => `var ${n}:e sekund`, seconds: (list) => `på sekund ${list} i minuten`,
    onHour: 'varje heltimme', pastHour: (list) => `varje timme vid ${list}`, minuteStep: (n) => `var ${n}:e minut`, stepFrom: (text, from) => `${text} med start vid ${from}`,
    hourly: (from, to) => `varje timme från ${from} till ${to}`, during: (text, hours) => `${text} under timmarna ${hours}`, hours: (minute, list) => `vid ${minute} under timmarna ${list}`,
    everyDay: 'varje dag', weekday: (list) => `varje ${list}`, day: (list) => `den ${list}`, last: 'den sista dagen', lastDays: (n) => `de ${n} sista dagarna`, fromEnd: (list) => `dag ${list} räknat från slutet`,
    ofMonth: 'i varje månad', inMonths: (list) => `i ${list}`, allOf: (list) => `varje dag i ${list}`, year: (list) => `år ${list}`, onlyIf: (list) => `men bara om det är en ${list}`, or: 'eller',
    utc: 'UTC-tid', zone: (zone) => `efter klockan i ${zone}`, onDays: (list, months) => `${list} i ${months}`,
  },
};

const MAX = { month: 12, day: 31, hour: 23, minute: 59, micro: 59999999 };
/** All values a field stands for, or null for "any". */
export function valuesIn(field, max) {
  if (!field) return null;
  const out = new Set();
  for (const { start, stop, repeat } of field) {
    const end = stop >= 0 ? stop : repeat > 0 ? max : start;
    const step = repeat > 0 ? repeat : stop >= 0 ? (max > 1000 ? 1000000 : 1) : 0;
    if (!step) out.add(start);
    else for (let value = start; value <= Math.min(end, max); value += step) { out.add(value); if (out.size > 100) return [...out]; }
  }
  return [...out].sort((a, b) => a - b);
}
const two = (n) => String(n).padStart(2, '0');
const second = (micro) => { const whole = Math.floor(micro / 1e6); const rest = micro % 1e6; return two(whole) + (rest ? `.${String(rest).padStart(6, '0').replace(/0+$/, '')}` : ''); };
/** Every hour, minute and second of one day the expression fits, as [hour, minute, micro]. Null when there are more than `most`. */
export function timesOfDay(spec, most = 1500) {
  const hours = valuesIn(spec.hour, MAX.hour) || Array.from({ length: 24 }, (_, i) => i);
  const minutes = valuesIn(spec.minute, MAX.minute) || Array.from({ length: 60 }, (_, i) => i);
  const micros = valuesIn(spec.micro, MAX.micro);
  if (!micros || hours.length * minutes.length * micros.length > most) return null;
  return hours.flatMap((h) => minutes.flatMap((m) => micros.map((s) => [h, m, s])));
}
/** 60 / step evenly from the first value on? Then the step. */
const evenStep = (list, all) => {
  if (list.length < 2) return 0;
  const step = list[1] - list[0];
  return list.every((value, i) => !i || value - list[i - 1] === step) && all % step === 0 && list.length === all / step ? step : 0;
};

export function explainCalendar(spec, lang) {
  const w = WORDS[lang];
  const list = (items, last = w.and) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}`);
  /** 8, 9, 10, 14 → "08–10, 14" */
  const runs = (values, show = String) => {
    const out = [];
    for (let i = 0; i < values.length; i += 1) {
      let j = i;
      while (values[j + 1] === values[j] + 1) j += 1;
      if (j - i > 1) out.push(`${show(values[i])}–${show(values[j])}`); else for (let k = i; k <= j; k += 1) out.push(show(values[k]));
      i = j;
    }
    return list(out);
  };

  const time = () => {
    const hours = valuesIn(spec.hour, MAX.hour), minutes = valuesIn(spec.minute, MAX.minute), micros = valuesIn(spec.micro, MAX.micro);
    const whole = micros?.length === 1 && micros[0] === 0;
    const few = hours && minutes && micros && hours.length * minutes.length * micros.length <= 8;
    if (few) return w.at(list(timesOfDay(spec).map(([h, m, s]) => `${two(h)}:${two(m)}${whole ? '' : `:${second(s)}`}`)));
    const minuteText = () => {
      if (!minutes) return w.everyMinute;
      const step = evenStep(minutes, 60);
      if (step === 1) return w.everyMinute;
      if (step) return minutes[0] ? w.stepFrom(w.minuteStep(step), `:${two(minutes[0])}`) : w.minuteStep(step);
      return w.pastHour(list(minutes.map((m) => `:${two(m)}`)));
    };
    let base;
    if (!hours) base = minutes?.length === 1 && minutes[0] === 0 ? w.onHour : minuteText();
    else if (minutes?.length === 1) {
      const row = hours.length > 2 && hours.at(-1) - hours[0] === hours.length - 1;
      base = row ? w.hourly(`${two(hours[0])}:${two(minutes[0])}`, `${two(hours.at(-1))}:${two(minutes[0])}`) : w.hours(`:${two(minutes[0])}`, runs(hours, two));
    } else base = w.during(minuteText(), runs(hours, two));
    if (whole) return base;
    const step = micros && evenStep(micros, 6e7);
    const part = !micros || step === 1e6 ? w.everySecond : step && step % 1e6 === 0 && !micros[0] ? w.secondStep(step / 1e6) : w.seconds(list(micros.slice(0, 12).map(second)) + (micros.length > 12 ? '…' : ''));
    return base === w.everyMinute ? part : `${part}, ${base}`;
  };

  const date = () => {
    const months = valuesIn(spec.month, MAX.month), days = valuesIn(spec.day, MAX.day), years = valuesIn(spec.year, 2199);
    const monthText = months && list(months.map((m) => w.months[m - 1]));
    const names = (last) => list(daysText(spec.days, w.days, ` ${w.to} `).split(','), last);
    const dayText = () => (daysText(spec.days).includes('..') ? names() : w.weekday(names())); // "Monday to Friday" but "every Monday"
    const some = spec.days > 0 && spec.days !== 127;
    let text;
    if (!days) text = some ? (monthText ? w.onDays(dayText(), monthText) : dayText()) : monthText ? w.allOf(monthText) : w.everyDay;
    else {
      let day;
      if (spec.fromEnd) {
        const [only] = spec.day;
        day = spec.day.length === 1 && only.repeat === 1 && only.stop < 0 ? w.lastDays(only.start) : days.length === 1 && days[0] === 1 ? w.last : w.fromEnd(spec.day.length === 1 && only.stop < 0 && !only.repeat ? String(only.start) : runs(days));
        if (spec.day.length === 1 && only.repeat === 1 && only.start === 1) day = w.last;
      } else day = w.day(runs(days));
      text = `${day} ${monthText ? w.inMonths(monthText) : w.ofMonth}`;
      if (some) text += `, ${w.onlyIf(names(w.or))}`;
    }
    return years ? `${text}, ${w.year(runs(years))}` : text;
  };

  const text = `${date()}, ${time()}${spec.utc ? ` (${w.utc})` : spec.zone ? ` (${w.zone(spec.zone)})` : ''}`;
  return text[0].toUpperCase() + text.slice(1);
}
