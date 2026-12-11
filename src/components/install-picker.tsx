"use client";
import * as React from "react";
import { Search } from "lucide-react";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge, TypeMark } from "@/components/badges";
import { customerLine } from "@/components/maintenance-bits";
import { useUi } from "@/components/ui-provider";
import { matchesQuery } from "@/lib/search";
import { useAssessments } from "@/lib/use-assessments";
import { cn } from "@/lib/utils";

/** Kies een installatie om in te plannen: zoek op klant, gemeente, fiche of omschrijving. */
export function InstallPicker() {
  const rows = useAssessments();
  const { openPlan } = useUi();
  const [q, setQ] = React.useState("");
  const [active, setActive] = React.useState(0);

  const results = React.useMemo(() => {
    const plannable = rows.filter((r) => !r.a.planned);
    return (q ? plannable.filter((r) => matchesQuery(r, q)) : plannable).slice(0, 8);
  }, [rows, q]);

  // Hetzelfde venster gaat meteen verder met het inplanformulier: geen tweede venster dat moet openen.
  function pick(id: string) {
    openPlan(id);
  }

  return (
    <>
        <DialogHeader>
          <DialogTitle>Onderhoud inplannen</DialogTitle>
          <DialogDescription>Zoek de klant of installatie. De dringendste staan bovenaan.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, results.length - 1));
              if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
              if (e.key === "Enter" && results[active]) pick(results[active].inst.id);
            }}
            placeholder="Klant, gemeente, fiche of omschrijving"
            aria-label="Zoek installatie"
            className="h-11 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-[15px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 focus-visible:outline-none"
          />
        </div>
        <ul className="-mx-1 max-h-[50vh] overflow-y-auto" role="listbox" aria-label="Installaties">
          {results.map((r, i) => {
            const c = customerLine(r);
            return (
              <li key={r.inst.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(r.inst.id)}
                  className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", i === active && "bg-muted")}
                >
                  <TypeMark type={r.inst.type} iconOnly />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.inst.description}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {c.name ?? "Geen klant gekoppeld"}
                      {c.city ? `, ${c.city}` : ""} · {r.inst.id}
                    </span>
                  </span>
                  <StatusBadge toestand={r.a.toestand} />
                </button>
              </li>
            );
          })}
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Geen installatie gevonden voor &ldquo;{q}&rdquo;.</li>}
        </ul>
    </>
  );
}
