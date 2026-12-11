"use client";
// Waar kwam je vandaan toen je een installatiefiche opende? Zo gaat "terug" naar die plek
// (overzicht, onderhoudslijst met filters, klant, planning, opvolging) en niet altijd naar Onderhoud.
// Per tabblad (sessionStorage); een fiche die vanuit een andere fiche geopend wordt, houdt de oorspronkelijke herkomst.
import * as React from "react";

const KEY = "verlinde-planner:fiche-herkomst";
const listeners = new Set<() => void>();

export function rememberOrigin() {
  const { pathname, search } = window.location;
  if (pathname.startsWith("/installaties/")) return;
  const params = new URLSearchParams(search);
  params.delete("vandaag");
  const q = params.toString();
  sessionStorage.setItem(KEY, q ? `${pathname}?${q}` : pathname);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** De herkomst-URL, of null als de fiche rechtstreeks geopend werd. */
export function useOrigin(): string | null {
  return React.useSyncExternalStore(subscribe, () => sessionStorage.getItem(KEY), () => null);
}

/** Klikken op een link naar een fiche onthoudt de huidige pagina als herkomst. */
export function useRememberOriginOnClick() {
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='/installaties/']");
      if (a) rememberOrigin();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}

/** Bovenste sectie van de app waartoe een herkomst-URL hoort. */
export function sectionOf(url: string | null): "/" | "/onderhoud" | "/planning" | "/opvolging" | "/klanten" {
  if (!url) return "/onderhoud";
  for (const s of ["/onderhoud", "/planning", "/opvolging", "/klanten"] as const) if (url.startsWith(s)) return s;
  return url === "/" || url.startsWith("/?") ? "/" : "/onderhoud";
}
