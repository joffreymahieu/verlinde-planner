// De opgeschoonde export, één keer ingeladen. Gemaakt met `npm run import-data`.
import raw from "../../data/data.json";
import type { Customer, Dataset, Installation, Resource } from "./types";
import { indexByInstallation } from "./maintenance";

export const data = raw as unknown as Dataset;

export const installationsById = new Map<string, Installation>(data.installations.map((i) => [i.id, i]));
export const customersById = new Map<string, Customer>(data.customers.map((c) => [c.id, c]));
export const resourcesById = new Map<string, Resource>(data.resources.map((r) => [r.id, r]));
export const workOrdersByInstallation = indexByInstallation(data.workOrders);

/** Wie kan onderhoud doen: techniekers en onderaannemer. Dirk (ADM/MGR) plant, maar staat ook in BuildDesk als resource. */
export const fieldResources = data.resources;

/** Herkenbare namen in plaats van afkortingen. Kort (voornaam) in compacte agenda's; een externe partij met haar bedrijfsnaam. */
export function personName(id: string, short = false): string {
  const r = resourcesById.get(id);
  if (!r) return id;
  const external = r.role === "EXT";
  const company = r.name.replace(/\s*\(.*\)$/, "");
  if (external) return short ? company : `${company} (onderaannemer)`;
  return short ? r.name.split(" ")[0] : r.name;
}

/** Gemeente uit "Straat 1, 8500 Kortrijk". */
export function cityOf(inst: Installation): string | null {
  const fromSite = inst.site?.match(/\d{4}\s+(.+)$/)?.[1];
  if (fromSite) return fromSite.trim();
  const c = inst.customerId ? customersById.get(inst.customerId) : undefined;
  return c?.city ?? null;
}

export function siteOf(inst: Installation): string | null {
  if (inst.site) return inst.site;
  const c = inst.customerId ? customersById.get(inst.customerId) : undefined;
  return c ? `${c.street}, ${c.postcode} ${c.city}` : null;
}

// ---------- mogelijke dubbels (zie lib/duplicates.ts) ----------
import { distinguishingLabel, relatedCustomers, siblingsOf, type RelatedCustomer, type Sibling } from "./duplicates";

export const relatedByCustomer: Map<string, RelatedCustomer[]> = relatedCustomers(data.customers);
export const siblingsById = new Map<string, Sibling[]>(
  data.installations.map((i) => [i.id, siblingsOf(i, data.installations, workOrdersByInstallation)]),
);

/** Omschrijving, met installatiejaar of fichenummer als dezelfde klant er meerdere met die naam heeft. */
export function installationName(inst: Installation): string {
  const extra = distinguishingLabel(inst, siblingsById.get(inst.id) ?? []);
  return extra ? `${inst.description} (${extra})` : inst.description;
}
