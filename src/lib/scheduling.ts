// Planningshulp: bezetting per technieker, overlap en geldigheid van een tijdslot. Pure functies.

import type { Dataset, PlannedVisit } from "./types";

export function toMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export interface BusySlot {
  date: string;
  resource: string;
  from: string;
  to: string;
  label: string;
  source: "app" | "builddesk";
  ref: string;
}

/** Alle bekende bezetting: tijdsloten van BuildDesk-bonnen en bezoeken uit deze app. */
export function allBusySlots(data: Dataset, visits: PlannedVisit[]): BusySlot[] {
  const instById = new Map(data.installations.map((i) => [i.id, i]));
  const custById = new Map(data.customers.map((c) => [c.id, c]));
  const out: BusySlot[] = [];
  for (const wo of data.workOrders) {
    for (const s of wo.planned) {
      if (!s.date) continue;
      const cust = wo.customerId ? custById.get(wo.customerId) : undefined;
      out.push({
        date: s.date, resource: s.resource, from: s.from, to: s.to,
        label: `${cust?.name ?? "Onbekende klant"}, ${wo.description} (${wo.id})`,
        source: "builddesk", ref: wo.id,
      });
    }
  }
  for (const v of visits) {
    const inst = instById.get(v.installationIds[0]);
    out.push({
      date: v.date, resource: v.resource, from: v.from, to: v.to,
      label: `${inst?.description ?? "Onderhoud"}${v.installationIds.length > 1 ? ` (+${v.installationIds.length - 1})` : ""}`,
      source: "app", ref: v.id,
    });
  }
  return out;
}

export function slotsFor(busy: BusySlot[], resource: string, date: string): BusySlot[] {
  return busy
    .filter((b) => b.resource === resource && b.date === date)
    .sort((a, b) => a.from.localeCompare(b.from));
}

export type SlotProblem =
  | { kind: "ongeldig-uur"; text: string }
  | { kind: "einde-voor-begin"; text: string }
  | { kind: "overlap"; text: string; with: BusySlot[] };

/** Controleer een nieuw tijdslot. Een overlap is een waarschuwing, geen blokkade. */
export function checkSlot(
  busy: BusySlot[],
  slot: { date: string; resource: string; from: string; to: string },
  ignoreRef?: string,
): SlotProblem[] {
  const from = toMinutes(slot.from), to = toMinutes(slot.to);
  if (from === null || to === null) return [{ kind: "ongeldig-uur", text: "Geef een uur in als uu:mm, bv. 08:30." }];
  if (to <= from) return [{ kind: "einde-voor-begin", text: "Het einduur moet na het beginuur liggen." }];
  const clashes = slotsFor(busy, slot.resource, slot.date).filter((b) => {
    if (b.ref === ignoreRef) return false;
    const bf = toMinutes(b.from), bt = toMinutes(b.to);
    if (bf === null || bt === null || bt <= bf) return false; // foutieve bronrij: geen overlap claimen
    return from < bt && bf < to;
  });
  return clashes.length
    ? [{ kind: "overlap", text: `${slot.resource} is dan al bezet.`, with: clashes }]
    : [];
}

/** Maandag van de week waarin een datum valt (ISO). */
export function mondayOf(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7; // ma = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function slotKey(b: { ref: string; date: string; from: string }): string {
  return `${b.ref}|${b.date}|${b.from}`;
}

/** Alle bestaande overlappingen per technieker en dag. Sleutel = slotKey, waarde = de bezoeken waarmee het botst. */
export function findConflicts(busy: BusySlot[]): Map<string, BusySlot[]> {
  const groups = new Map<string, BusySlot[]>();
  for (const b of busy) {
    const k = `${b.resource}|${b.date}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(b);
  }
  const out = new Map<string, BusySlot[]>();
  for (const list of groups.values()) {
    for (const a of list) {
      const af = toMinutes(a.from), at = toMinutes(a.to);
      if (af === null || at === null || at <= af) continue;
      const clashes = list.filter((b) => {
        if (b === a) return false;
        const bf = toMinutes(b.from), bt = toMinutes(b.to);
        if (bf === null || bt === null || bt <= bf) return false;
        return af < bt && bf < at;
      });
      if (clashes.length) out.set(slotKey(a), clashes);
    }
  }
  return out;
}

/** Eerstvolgende werkdag na een datum. */
export function nextWorkday(iso: string): string {
  let d = addDays(iso, 1);
  while ([0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay())) d = addDays(d, 1);
  return d;
}
