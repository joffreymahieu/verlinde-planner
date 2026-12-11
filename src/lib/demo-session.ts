"use client";
// Gesimuleerde login voor de demo. Dit is GEEN beveiliging: alle gegevens zitten in de browserbundel.
// Alleen de sessiestatus wordt onthouden (sessionStorage, dus voor de duur van het tabblad); nooit het wachtwoord.
import * as React from "react";

export const SESSION_KEY = "verlinde:demo-sessie";
export const LOGIN_PATH = "/inloggen";

/** Fictief demo-account voor Dirk. Niet afkomstig uit de BuildDesk-export. */
export const DEMO_ACCOUNT = { email: "dirk@verlinde-demo.be", password: "Onderhoud-demo-2026" } as const;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
}

/** true = ingelogd, false = niet ingelogd, null = nog onbekend (server of eerste render). */
export function useDemoSession(): boolean | null {
  return React.useSyncExternalStore(subscribe, () => sessionStorage.getItem(SESSION_KEY) === "1", () => null);
}

export function checkDemoLogin(email: string, password: string): boolean {
  return email.trim().toLowerCase() === DEMO_ACCOUNT.email && password === DEMO_ACCOUNT.password;
}

export function startDemoSession() {
  sessionStorage.setItem(SESSION_KEY, "1");
  notify();
}

/** Wist alleen de demo-sessie; bezoeken en instellingen in localStorage blijven staan. */
export function endDemoSession() {
  sessionStorage.removeItem(SESSION_KEY);
  notify();
}

/** Alleen een interne pad als bestemming na inloggen (geen externe of protocol-relatieve URL). */
export function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || raw.startsWith(LOGIN_PATH)) return "/";
  return raw;
}

export function loginUrlFor(pathWithSearch: string): string {
  return pathWithSearch === "/" ? LOGIN_PATH : `${LOGIN_PATH}?naar=${encodeURIComponent(pathWithSearch)}`;
}
