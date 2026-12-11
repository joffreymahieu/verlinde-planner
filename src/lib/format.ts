// Datums in gewone taal. ISO-datums zonder tijdzone.
const DAYS = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

function parts(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  return { dow: d.getUTCDay(), day: d.getUTCDate(), month: d.getUTCMonth(), year: d.getUTCFullYear() };
}

/** "dinsdag 15 december" */
export function longDate(iso: string, withYear = false): string {
  const p = parts(iso);
  return `${DAYS[p.dow]} ${p.day} ${MONTHS[p.month]}${withYear ? ` ${p.year}` : ""}`;
}

const MONTHS_SHORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** "di 15 dec" */
export function dayLabel(iso: string): string {
  const p = parts(iso);
  return `${DAYS[p.dow].slice(0, 2)} ${p.day} ${MONTHS_SHORT[p.month]}`;
}

export function weekdayShort(iso: string): string {
  return DAYS[parts(iso).dow].slice(0, 2);
}

export function isWeekend(iso: string): boolean {
  const d = parts(iso).dow;
  return d === 0 || d === 6;
}

export function greeting(hour: number): string {
  if (hour < 12) return "Goedemorgen";
  if (hour < 18) return "Goedemiddag";
  return "Goedenavond";
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
