"use client";
// Globale zoekfunctie: vanaf elke pagina, klanten en installaties, opent rechtstreeks de fiche.
// De zoekvelden bij Onderhoud en Klanten filteren alleen hun lijst; de zoekfunctie bij inplannen heeft haar eigen flow.
import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Search, UsersRound, X } from "lucide-react";
import { TypeMark } from "@/components/badges";
import { customersById, data, installationName } from "@/lib/data";
import { searchCustomers, searchInstallations } from "@/lib/global-search";
import { cn } from "@/lib/utils";
import { rememberOrigin } from "@/lib/origin";

const MAX_CUSTOMERS = 5;
const MAX_INSTALLATIONS = 8;

const Ctx = React.createContext<{ open: () => void }>({ open: () => {} });
export const useGlobalSearch = () => React.useContext(Ctx);

export function GlobalSearchProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = React.useState(false);
  // Zonder Radix-trigger onthouden we zelf wie het venster opende, om de focus daarna terug te zetten.
  const opener = React.useRef<HTMLElement | null>(null);
  const open = React.useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null;
    setOpen(true);
  }, []);

  // "/" of Ctrl/Cmd+K opent de zoekfunctie, behalve tijdens het typen in een ander veld of in een venster.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t?.closest("input, textarea, select, [contenteditable=true]");
      const inDialog = document.querySelector("[role=dialog]");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing && !inDialog)) {
        if (inDialog && !isOpen) return;
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, open]);

  return (
    <Ctx.Provider value={React.useMemo(() => ({ open }), [open])}>
      {children}
      <DialogPrimitive.Root open={isOpen} onOpenChange={setOpen}>
        {isOpen && <SearchDialog onDone={() => setOpen(false)} opener={opener} />}
      </DialogPrimitive.Root>
    </Ctx.Provider>
  );
}

type Result = { key: string; href: string; kind: "klant" | "installatie"; node: React.ReactNode };

function SearchDialog({ onDone, opener }: { onDone: () => void; opener: React.RefObject<HTMLElement | null> }) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [active, setActive] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  const trimmed = q.trim();
  // Op gsm verkleint het schermtoetsenbord de zichtbare ruimte, maar niet altijd "dvh". We volgen de
  // zichtbare viewport, zodat zoekveld, resultaten (scrollbaar) en de sluitknop bereikbaar blijven.
  const [viewH, setViewH] = React.useState<number | null>(null);
  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setViewH(vv.height);
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  const { customers, installations, moreC, moreI } = React.useMemo(() => {
    if (!trimmed) return { customers: [], installations: [], moreC: 0, moreI: 0 };
    const c = searchCustomers(data.customers, trimmed);
    const i = searchInstallations(data.installations, (x) => (x.customerId ? customersById.get(x.customerId) : undefined), trimmed);
    return {
      customers: c.slice(0, MAX_CUSTOMERS).map((h) => h.item),
      installations: i.slice(0, MAX_INSTALLATIONS).map((h) => h.item),
      moreC: Math.max(0, c.length - MAX_CUSTOMERS),
      moreI: Math.max(0, i.length - MAX_INSTALLATIONS),
    };
  }, [trimmed]);

  const counts = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const i of data.installations) if (i.customerId) m.set(i.customerId, (m.get(i.customerId) ?? 0) + 1);
    return m;
  }, []);

  const results: Result[] = [
    ...customers.map((c) => ({
      key: c.id,
      href: `/klanten/${c.id}`,
      kind: "klant" as const,
      node: (
        <>
          <span className="grid size-8 shrink-0 place-items-center rounded-md border bg-card text-foreground-2" aria-hidden>
            <UsersRound className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{c.name}</span>
            <span className="block truncate text-[13px] text-muted-foreground">
              {c.street}, {c.postcode} {c.city}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs text-muted-foreground">
            {c.id}
            <span className="block">{counts.get(c.id) ?? 0} inst.</span>
          </span>
        </>
      ),
    })),
    ...installations.map((i) => {
      const c = i.customerId ? customersById.get(i.customerId) : undefined;
      return {
        key: i.id,
        href: `/installaties/${i.id}`,
        kind: "installatie" as const,
        node: (
          <>
            <span className="grid size-8 shrink-0 place-items-center rounded-md border bg-card" aria-hidden>
              <TypeMark type={i.type} iconOnly />
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-medium">{installationName(i)}</span>
              <span className="block truncate text-[13px] text-muted-foreground">{c ? `${c.name}, ${c.city}` : "Geen klant gekoppeld"}</span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">Fiche {i.id}</span>
          </>
        ),
      };
    }),
  ];
  const safeActive = Math.min(active, Math.max(0, results.length - 1));

  React.useEffect(() => {
    listRef.current?.querySelector(`[data-index="${safeActive}"]`)?.scrollIntoView({ block: "nearest" });
  }, [safeActive]);

  function go(r: Result) {
    rememberOrigin();
    onDone();
    router.push(r.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((safeActive + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((safeActive - 1 + results.length) % results.length);
    } else if (e.key === "Home" && e.ctrlKey) {
      setActive(0);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[safeActive]);
    }
  }

  const optionId = (n: number) => `gs-opt-${n}`;
  const section = (kind: Result["kind"], title: string, more: number) => {
    const items = results.map((r, n) => ({ r, n })).filter((x) => x.r.kind === kind);
    if (!items.length) return null;
    return (
      <div role="group" aria-labelledby={`gs-h-${kind}`} className="py-1.5">
        <div id={`gs-h-${kind}`} className="px-4 pt-1.5 pb-1 text-xs font-semibold text-muted-foreground sm:px-5">
          {title}
        </div>
        {items.map(({ r, n }) => (
          <div
            key={r.key}
            id={optionId(n)}
            role="option"
            aria-selected={n === safeActive}
            data-index={n}
            data-href={r.href}
            onMouseMove={() => n !== safeActive && setActive(n)}
            onClick={() => go(r)}
            className={cn(
              "mx-2 flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm sm:px-3",
              n === safeActive ? "bg-selected" : "",
            )}
          >
            {r.node}
          </div>
        ))}
        {more > 0 && (
          <p className="px-4 pt-1 text-xs text-muted-foreground sm:px-5">
            Nog {more} {kind === "klant" ? (more === 1 ? "klant" : "klanten") : more === 1 ? "installatie" : "installaties"}. Typ verder om te verfijnen.
          </p>
        )}
      </div>
    );
  };

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy/40" />
      <DialogPrimitive.Content
        data-global-search
        aria-describedby="gs-help"
        style={viewH ? { maxHeight: `min(85dvh, ${Math.round(viewH - 12)}px)` } : undefined}
        className="fixed inset-x-0 top-0 z-50 flex max-h-[85dvh] flex-col overflow-hidden rounded-b-xl border bg-card shadow-lift sm:inset-x-auto sm:top-[12vh] sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2 sm:rounded-lg"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          const el = opener.current;
          if (el?.isConnected && el !== document.body) el.focus({ preventScroll: true });
        }}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          document.getElementById("gs-input")?.focus();
        }}
      >
        <DialogPrimitive.Title className="sr-only">Zoeken in klanten en installaties</DialogPrimitive.Title>
        <div className="flex items-center gap-3 border-b px-4 sm:px-5">
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <input
            id="gs-input"
            type="search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="gs-list"
            aria-activedescendant={results.length ? optionId(safeActive) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder="Klant of installatie: naam, adres, gemeente of nummer"
            className="h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <DialogPrimitive.Close className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Sluiten">
            <X className="size-4" />
          </DialogPrimitive.Close>
        </div>

        <div ref={listRef} id="gs-list" role="listbox" aria-label="Resultaten" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {section("klant", "Klanten", moreC)}
          {section("installatie", "Installaties", moreI)}
        </div>

        {results.length === 0 && (
          <div className="px-5 py-8 text-center" aria-live="polite">
            {trimmed ? (
              <p className="font-medium">Geen klant of installatie gevonden voor &ldquo;{trimmed}&rdquo;.</p>
            ) : (
              <p className="font-medium">Zoek een klant of installatie.</p>
            )}
            <p className="mt-1 text-sm text-muted-foreground">Op naam, straat, gemeente, klantnummer of fichenummer.</p>
          </div>
        )}

        <p
          id="gs-help"
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-t bg-subtle px-4 py-2.5 text-xs text-muted-foreground sm:px-5",
            // Met het schermtoetsenbord open gaat de ruimte naar de resultaten; de uitleg blijft voor schermlezers.
            viewH !== null && viewH < 520 && "sr-only",
          )}
        >
          <span>Zoekt in alle klanten en installaties. De zoekvelden bij Onderhoud en Klanten filteren alleen die lijst.</span>
          <span className="hidden sm:inline">
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> kiezen, <Kbd>Enter</Kbd> openen, <Kbd>Esc</Kbd> sluiten
          </span>
        </p>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border bg-card px-1 font-sans text-[11px] text-foreground">{children}</kbd>;
}

/** Zoekveld bovenaan de zijbalk (donker). Opent het zoekvenster. Ingeklapt: alleen het icoon. */
export function SidebarSearch({ collapsed }: { collapsed?: boolean }) {
  const { open } = useGlobalSearch();
  return (
    <button
      type="button"
      onClick={open}
      data-global-search-trigger
      title={collapsed ? "Zoeken (/)" : undefined}
      className={cn(
        "flex h-9 w-full items-center gap-2.5 rounded-md border border-white/10 bg-white/[0.06] text-left text-[13px] text-sidebar-muted transition-colors hover:border-white/20 hover:bg-white/10 hover:text-sidebar-foreground",
        collapsed ? "justify-center px-0" : "px-3",
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className={cn("flex-1", collapsed && "sr-only")}>Zoeken</span>
      {!collapsed && (
        <kbd className="rounded-sm border border-white/15 px-1.5 font-sans text-[11px] text-sidebar-muted" aria-hidden>
          /
        </kbd>
      )}
      <span className="sr-only">: klanten en installaties</span>
    </button>
  );
}

/** Zoekknop in de compacte header op gsm en tablet. */
export function HeaderSearch() {
  const { open } = useGlobalSearch();
  return (
    <button
      type="button"
      onClick={open}
      data-global-search-trigger
      aria-label="Zoeken in klanten en installaties"
      className="grid size-9 place-items-center rounded-md border border-input bg-card text-foreground hover:bg-hover"
    >
      <Search className="size-[18px]" aria-hidden />
    </button>
  );
}
