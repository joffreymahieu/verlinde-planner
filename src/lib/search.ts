import { cityOf, customersById } from "./data";
import type { Installation } from "./types";

/** Vrij zoeken op fiche, omschrijving, klant (nummer en naam), adres en gemeente. */
export function matchesQuery(r: { inst: Installation }, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const c = r.inst.customerId ? customersById.get(r.inst.customerId) : undefined;
  const hay = [r.inst.id, r.inst.description, r.inst.customerId, c?.name, r.inst.site, cityOf(r.inst)].join(" ").toLowerCase();
  return needle.split(/\s+/).every((part) => hay.includes(part));
}
