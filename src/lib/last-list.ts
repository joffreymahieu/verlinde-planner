"use client";
// Onthoudt de laatst gebruikte filters van de onderhoudslijst (per tabblad), zodat "terug" ze herstelt.
import * as React from "react";

const KEY = "verlinde-planner:last-list";
const DEFAULT = "/onderhoud";
const listeners = new Set<() => void>();

export function rememberList(url: string) {
  sessionStorage.setItem(KEY, url);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useLastListUrl(): string {
  return React.useSyncExternalStore(subscribe, () => sessionStorage.getItem(KEY) ?? DEFAULT, () => DEFAULT);
}

// Hetzelfde voor de klantenlijst: "Terug naar klanten" herstelt zoekterm en type.
const CUSTOMERS_KEY = "verlinde-planner:last-customers";

export function rememberCustomerList(url: string) {
  sessionStorage.setItem(CUSTOMERS_KEY, url);
  listeners.forEach((l) => l());
}

export function useLastCustomerListUrl(): string {
  return React.useSyncExternalStore(subscribe, () => sessionStorage.getItem(CUSTOMERS_KEY) ?? "/klanten", () => "/klanten");
}
