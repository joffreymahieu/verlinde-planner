"use client";
// Bezoeken die in deze app gepland worden, bewaard in localStorage van deze browser.
// Beperking van het prototype: bewaard in de browser van dit toestel, niet gedeeld. Later: een gedeelde databank.

import * as React from "react";
import type { PlannedVisit } from "./types";
import { isActive, withoutInstallation, withoutVisit, withUpdate } from "./visits";

const KEY = "verlinde-planner:visits:v1";

// ---- extern geheugen (localStorage) met een kleine abonnementslijst ----
const listeners = new Set<() => void>();
let cache: { raw: string | null; visits: PlannedVisit[] } = { raw: null, visits: [] };

function readVisits(): PlannedVisit[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    let visits: PlannedVisit[] = [];
    try {
      visits = raw ? JSON.parse(raw) : [];
    } catch {
      visits = []; // kapotte opslag: leeg starten
    }
    cache = { raw, visits };
  }
  return cache.visits;
}
function writeVisits(visits: PlannedVisit[]) {
  localStorage.setItem(KEY, JSON.stringify(visits));
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === KEY && l(); // andere tabbladen
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}
const EMPTY: PlannedVisit[] = [];

function localToday(): string {
  // Optioneel ?vandaag=jjjj-mm-dd, om de demo op een vaste datum te tonen.
  const override = new URLSearchParams(window.location.search).get("vandaag");
  if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const noop = () => () => {};

interface Store {
  ready: boolean;
  today: string;
  /** Actieve bezoeken (niet geannuleerd). */
  visits: PlannedVisit[];
  addVisit: (v: Omit<PlannedVisit, "id" | "createdAt">) => PlannedVisit;
  /** Geeft false als er inhoudelijk niets veranderde. */
  updateVisit: (id: string, patch: Partial<Omit<PlannedVisit, "id" | "createdAt">>) => boolean;
  /** Haal één installatie uit een bezoek. Was het de laatste, dan verdwijnt het bezoek. */
  removeInstallationFromVisit: (id: string, installationId: string) => void;
  removeVisit: (id: string) => void;
  /** Zet een bezoek terug zoals het was (ongedaan maken). */
  restoreVisit: (v: PlannedVisit) => void;
  resetVisits: () => void;
}

const Ctx = React.createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // Op de server (en bij de eerste render) is er geen localStorage: dan is ready false.
  const ready = React.useSyncExternalStore(noop, () => true, () => false);
  const today = React.useSyncExternalStore(noop, localToday, () => "");
  const allVisits = React.useSyncExternalStore(subscribe, readVisits, () => EMPTY);
  const visits = React.useMemo(() => allVisits.filter(isActive), [allVisits]);

  const value = React.useMemo<Store>(
    () => ({
      ready,
      today,
      visits,
      addVisit: (v) => {
        const visit: PlannedVisit = { ...v, id: `APP-${Date.now().toString(36)}`, createdAt: new Date().toISOString() };
        writeVisits([...readVisits(), visit]);
        return visit;
      },
      updateVisit: (id, patch) => {
        const r = withUpdate(readVisits(), id, patch, new Date().toISOString());
        if (r.changed) writeVisits(r.visits);
        return r.changed;
      },
      removeInstallationFromVisit: (id, installationId) =>
        writeVisits(withoutInstallation(readVisits(), id, installationId, new Date().toISOString())),
      removeVisit: (id) => writeVisits(withoutVisit(readVisits(), id)),
      restoreVisit: (visit) => writeVisits([...readVisits().filter((v) => v.id !== visit.id), visit]),
      resetVisits: () => writeVisits([]),
    }),
    [ready, today, visits],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = React.useContext(Ctx);
  if (!s) throw new Error("useStore buiten StoreProvider");
  return s;
}
