// Globale zoekfunctie: klanten en installaties op naam, adres, gemeente of nummer.
// Los van de lijstfilters bij Onderhoud en Klanten, die alleen hun eigen lijst filteren.
import type { Customer, Installation } from "./types";

export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export interface Hit<T> {
  item: T;
  score: number;
}

function score(fields: { id: string; name: string; rest: string }, q: string): number | null {
  const parts = norm(q).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  const id = norm(fields.id);
  const name = norm(fields.name);
  const hay = `${id} ${name} ${norm(fields.rest)}`;
  if (!parts.every((p) => hay.includes(p))) return null;
  const whole = parts.join(" ");
  if (id === whole) return 0;
  if (id.startsWith(whole)) return 1;
  if (name.startsWith(whole)) return 2;
  if (name.split(/\s+/).some((w) => w.startsWith(parts[0]))) return 3;
  return 4;
}

export function searchCustomers(customers: Customer[], q: string): Hit<Customer>[] {
  const out: Hit<Customer>[] = [];
  for (const c of customers) {
    const s = score({ id: c.id, name: c.name, rest: `${c.street} ${c.postcode} ${c.city}` }, q);
    if (s !== null) out.push({ item: c, score: s });
  }
  return out.sort((a, b) => a.score - b.score || a.item.name.localeCompare(b.item.name));
}

export function searchInstallations(
  installations: Installation[],
  customerOf: (i: Installation) => Customer | undefined,
  q: string,
): Hit<Installation>[] {
  const out: Hit<Installation>[] = [];
  for (const i of installations) {
    const c = customerOf(i);
    const s = score({ id: i.id, name: i.description, rest: `${c?.name ?? ""} ${c?.id ?? ""} ${i.site ?? ""} ${c?.city ?? ""}` }, q);
    if (s !== null) out.push({ item: i, score: s });
  }
  return out.sort((a, b) => a.score - b.score || a.item.description.localeCompare(b.item.description) || a.item.id.localeCompare(b.item.id));
}
