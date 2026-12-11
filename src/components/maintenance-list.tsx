"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ListFilter, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { InstallationRow, LIST_COLS } from "@/components/installation-row";
import { Loading, Page, PageHeader } from "@/components/app-shell";
import { fieldResources } from "@/lib/data";
import { ACTION_LABEL, TOESTAND_LABEL, TOESTANDEN, TYPE_LABEL, VIEWS, VIEW_LABEL, inView, type ActionKind, type View } from "@/lib/maintenance";
import { matchesQuery } from "@/lib/search";
import { rememberList } from "@/lib/last-list";
import { useStore } from "@/lib/store";
import { useAssessments } from "@/lib/use-assessments";
import { cn } from "@/lib/utils";

export function MaintenanceList() {
  const { ready } = useStore();
  const rows = useAssessments();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // Filters staan in de URL: deelbaar, en "terug" brengt je naar dezelfde lijst.
  const rawView = params.get("weergave");
  const view: View = VIEWS.includes(rawView as View) ? (rawView as View) : "te-plannen";
  const toestand = params.get("toestand") ?? "";
  const type = params.get("type") ?? "";
  const tech = params.get("tech") ?? "";
  const action = params.get("actie") ?? "";
  const q = params.get("q") ?? "";
  const query = params.toString();

  // Het zoekveld volgt de URL. Typen wijzigt eerst het veld en daarna de URL; komt de URL van elders
  // (terugknop, link, filters wissen), dan neemt het veld die waarde over. Zo tonen veld en tabel altijd hetzelfde.
  const [draft, setDraft] = React.useState({ text: q, source: q });
  if (draft.source !== q) setDraft({ text: q, source: q });

  React.useEffect(() => {
    rememberList(query ? `${pathname}?${query}` : pathname);
  }, [pathname, query]);

  function setParams(patch: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const s = next.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }

  const base = rows.filter((r) => {
    if (type === "ANDER" ? r.inst.type === "BRAND" : type && r.inst.type !== type) return false;
    if (tech && r.inst.responsible !== tech) return false;
    if (toestand && r.a.toestand !== toestand) return false;
    if (action && !r.a.actions.some((x) => x.kind === action)) return false;
    if (q && !matchesQuery(r, q)) return false;
    return true;
  });
  const filtered = base.filter((r) => inView(r.a, view));
  const count = (v: View) => base.filter((r) => inView(r.a, v)).length;
  const hasFilters = Boolean(type || tech || q || action || toestand || view !== "te-plannen");

  if (!ready) return <Loading />;

  return (
    <Page>
      <PageHeader
        title="Onderhoud"
        description="Wat het langst te laat is, staat bovenaan. Ingepland is nog niet uitgevoerd: de toestand blijft zichtbaar tot het onderhoud geregistreerd is."
      />

      {/* Vier lijsten, met aantallen binnen de andere filters */}
      <div className="-mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Lijst" className="inline-flex gap-0.5 rounded-md border bg-subtle p-0.5">
          {VIEWS.map((v) => {
            const on = view === v;
            return (
              <button
                key={v}
                role="tab"
                aria-selected={on}
                type="button"
                onClick={() => setParams({ weergave: v === "te-plannen" ? "" : v })}
                className={cn(
                  "flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[13px] whitespace-nowrap transition-colors",
                  on ? "bg-card font-medium text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {VIEW_LABEL[v]}
                <span className={cn("tabular-nums", on ? "text-muted-foreground" : "text-muted-foreground/70")}>{count(v)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <ListFilter className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            placeholder="Filter deze lijst: klant, gemeente, fiche"
            aria-label="Deze lijst filteren"
            className="pl-9"
            value={draft.text}
            onChange={(e) => {
              setDraft({ text: e.target.value, source: q });
              setParams({ q: e.target.value });
            }}
          />
        </div>
        <NativeSelect value={toestand} onChange={(e) => setParams({ toestand: e.target.value })} aria-label="Toestand" className="flex-1 sm:flex-none">
          <option value="">Elke toestand</option>
          {TOESTANDEN.map((t) => (
            <option key={t} value={t}>
              {TOESTAND_LABEL[t]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={type} onChange={(e) => setParams({ type: e.target.value })} aria-label="Type" className="flex-1 sm:flex-none">
          <option value="">Alle types</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={tech} onChange={(e) => setParams({ tech: e.target.value })} aria-label="Verantwoordelijke" className="flex-1 sm:flex-none">
          <option value="">Alle verantwoordelijken</option>
          {fieldResources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </NativeSelect>
        {action && action in ACTION_LABEL && (
          <button
            type="button"
            onClick={() => setParams({ actie: "" })}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-[13px] hover:bg-muted"
            aria-label={`Filter ${ACTION_LABEL[action as ActionKind]} weghalen`}
          >
            {ACTION_LABEL[action as ActionKind]} <X className="size-3.5" aria-hidden />
          </button>
        )}
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => router.replace(pathname, { scroll: false })}>
            <X /> Filters wissen
          </Button>
        )}
        <span className="ml-auto text-[13px] text-muted-foreground" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "installatie" : "installaties"}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-card/60 px-6 py-12 text-center">
          <p className="font-medium">Geen installaties met deze filters</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {q ? <>Niets gevonden voor &ldquo;{q}&rdquo;. </> : null}Probeer een andere lijst of wis de filters.
          </p>
          {hasFilters && (
            <Button variant="outline" size="sm" className="mt-4" onClick={() => router.replace(pathname, { scroll: false })}>
              Filters wissen
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card shadow-soft">
          {/* Kolomkoppen vanaf tablet; elke rij opent in zijn geheel de fiche, de knop rechts plant in */}
          <div className="hidden border-b bg-subtle px-4 py-2 text-xs font-medium text-muted-foreground md:flex">
            <div className={cn("flex-1", LIST_COLS)}>
              <span>Klant en installatie</span>
              <span>Toestand</span>
              <span>Laatste onderhoud</span>
              <span>Volgend onderhoud</span>
            </div>
            <span className="w-[140px] shrink-0 text-center">Actie</span>
          </div>
          <ul className="divide-y divide-border/70">
            {filtered.map((r) => (
              <InstallationRow key={r.inst.id} r={r} variant="full" />
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}
