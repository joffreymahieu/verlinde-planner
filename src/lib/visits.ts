// Pure bewerkingen op geplande bezoeken. De store bewaart het resultaat (in dit prototype: localStorage).
import type { PlannedVisit, VisitContent } from "./types";

export function contentOf(v: Pick<PlannedVisit, keyof VisitContent>): VisitContent {
  return {
    installationIds: [...v.installationIds],
    date: v.date,
    resource: v.resource,
    from: v.from,
    to: v.to,
    workOrders: Object.fromEntries(Object.entries(v.workOrders ?? {}).filter(([id]) => v.installationIds.includes(id))),
  };
}

export function sameContent(a: VisitContent, b: VisitContent): boolean {
  const key = (c: VisitContent) =>
    JSON.stringify([
      [...c.installationIds].sort(),
      c.date,
      c.resource,
      c.from,
      c.to,
      Object.entries(c.workOrders).sort(([x], [y]) => x.localeCompare(y)),
    ]);
  return key(a) === key(b);
}

export function isActive(v: PlannedVisit): boolean {
  return !v.cancelledAt;
}

/**
 * Wijzig een bezoek. Verandert de inhoud niet (zelfde datum, uur, technieker, installaties en werkbonnen),
 * dan blijft alles zoals het was. Geeft terug of er iets veranderde.
 */
export function withUpdate(
  visits: PlannedVisit[],
  visitId: string,
  patch: Partial<PlannedVisit>,
  now: string,
): { visits: PlannedVisit[]; changed: boolean } {
  let changed = false;
  const out = visits.map((v) => {
    if (v.id !== visitId) return v;
    const next = { ...v, ...patch, id: v.id, createdAt: v.createdAt };
    if (sameContent(contentOf(next), contentOf(v))) return v;
    changed = true;
    return { ...next, updatedAt: now };
  });
  return { visits: changed ? out : visits, changed };
}

/** Annuleer een bezoek: het verdwijnt. Ongedaan maken zet het terug zoals het was. */
export function withoutVisit(visits: PlannedVisit[], visitId: string): PlannedVisit[] {
  return visits.filter((v) => v.id !== visitId);
}

/** Haal één installatie uit een bezoek. Was het de laatste, dan wordt het bezoek geannuleerd. */
export function withoutInstallation(visits: PlannedVisit[], visitId: string, installationId: string, now: string): PlannedVisit[] {
  const v = visits.find((x) => x.id === visitId);
  if (!v) return visits;
  const installationIds = v.installationIds.filter((x) => x !== installationId);
  if (installationIds.length === 0) return withoutVisit(visits, visitId);
  const workOrders = { ...(v.workOrders ?? {}) };
  delete workOrders[installationId];
  return visits.map((x) => (x.id === visitId ? { ...x, installationIds, workOrders, updatedAt: now } : x));
}

/** Aantal bezoeken en aantal installaties daarin: 2 bezoeken met samen 3 installaties zijn geen 3 bezoeken. */
export function countVisits(visits: PlannedVisit[], from: string): { visits: number; installations: number } {
  const upcoming = visits.filter((v) => isActive(v) && v.date >= from);
  return { visits: upcoming.length, installations: upcoming.reduce((n, v) => n + v.installationIds.length, 0) };
}
