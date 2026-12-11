// Mogelijke dubbele registraties. We voegen niets samen: we tonen wat de gegevens zeggen,
// zodat Dirk kan beslissen. Zie README, "Klanten, installaties en mogelijke dubbels".
import type { Customer, Installation, WorkOrder } from "./types";
import { isDone } from "./maintenance";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const addressOf = (c: Customer) => `${c.street}, ${c.postcode} ${c.city}`;

export interface RelatedCustomer {
  customer: Customer;
  /** same-address: zelfde naam en adres, of een notitie die ernaar verwijst. other-address: zelfde naam, ander adres. */
  kind: "same-address" | "other-address";
}

export function relatedCustomers(all: Customer[]): Map<string, RelatedCustomer[]> {
  const byName = new Map<string, Customer[]>();
  for (const c of all) {
    const k = norm(c.name);
    byName.set(k, [...(byName.get(k) ?? []), c]);
  }
  const out = new Map<string, RelatedCustomer[]>();
  for (const c of all) {
    const same = (byName.get(norm(c.name)) ?? []).filter((o) => o.id !== c.id);
    const noted = all.filter(
      (o) => o.id !== c.id && (c.dataQualityNote?.includes(o.id) || o.dataQualityNote?.includes(c.id)) && !same.includes(o),
    );
    const list = [...same, ...noted].map((o) => ({
      customer: o,
      kind:
        addressOf(o).toLowerCase() === addressOf(c).toLowerCase() || c.dataQualityNote?.includes(o.id) || o.dataQualityNote?.includes(c.id)
          ? ("same-address" as const)
          : ("other-address" as const),
    }));
    if (list.length) out.set(c.id, list.sort((a, b) => a.kind.localeCompare(b.kind) * -1 || a.customer.id.localeCompare(b.customer.id)));
  }
  return out;
}

export interface Sibling {
  inst: Installation;
  /** Wat verschilt, in gewone woorden. */
  differences: string[];
  /** Duidt de historiek op een vervanging? Alleen als de werkbonnen het tonen. */
  hint: "mogelijk-vervangen" | "beide-in-gebruik" | "identiek" | null;
  hintText: string | null;
}

const year = (iso: string | null) => iso?.slice(0, 4) ?? null;

/** Andere installaties van dezelfde klant, met hetzelfde type en dezelfde omschrijving. */
export function siblingsOf(inst: Installation, all: Installation[], wos: Map<string, WorkOrder[]>): Sibling[] {
  if (!inst.customerId) return [];
  const key = norm(inst.description);
  return all
    .filter((o) => o.id !== inst.id && o.customerId === inst.customerId && o.type === inst.type && norm(o.description) === key)
    .map((o) => {
      const differences: string[] = [];
      if (o.installedOn !== inst.installedOn) differences.push("installatiedatum");
      if (o.sourceFrequency.trim() !== inst.sourceFrequency.trim()) differences.push("interval");
      const comps = (i: Installation) => i.components.map((c) => `${c.qty}x${c.article}`).sort().join("|");
      if (comps(o) !== comps(inst)) differences.push("onderdelen");

      let hint: Sibling["hint"] = null;
      let hintText: string | null = null;
      if (differences.length === 0) {
        hint = "identiek";
        hintText = "Zelfde gegevens op beide fiches: mogelijk twee keer ingegeven.";
      } else {
        // Welke is de oudste, en heeft die nog werkbonnen na de installatie van de nieuwste?
        const [older, newer] = (o.installedOn ?? "") < (inst.installedOn ?? "") ? [o, inst] : [inst, o];
        if (older.installedOn && newer.installedOn) {
          const olderWos = (wos.get(older.id) ?? []).filter((w) => w.date && isDone(w));
          const after = olderWos.filter((w) => w.date! > newer.installedOn!);
          if (olderWos.length && after.length === 0) {
            hint = "mogelijk-vervangen";
            hintText = `Op fiche ${older.id} staat geen uitgevoerde werkbon meer na ${year(newer.installedOn)}, het jaar van fiche ${newer.id}. Mogelijk vervangen.`;
          } else if (after.length) {
            hint = "beide-in-gebruik";
            hintText = `Fiche ${older.id} kreeg nog onderhoud na de installatie van fiche ${newer.id}. Waarschijnlijk twee systemen of een uitbreiding.`;
          }
        }
      }
      return { inst: o, differences, hint, hintText };
    });
}

/**
 * Herkenbare naam als dezelfde klant meerdere installaties met dezelfde omschrijving heeft:
 * we voegen het installatiejaar toe, of het fichenummer als er geen datum is. We verzinnen geen namen.
 */
export function distinguishingLabel(inst: Installation, siblings: Sibling[]): string | null {
  if (!siblings.length) return null;
  const y = year(inst.installedOn);
  const sameYear = siblings.some((s) => year(s.inst.installedOn) === y);
  return y && !sameYear ? `geïnstalleerd ${y}` : `fiche ${inst.id}`;
}
