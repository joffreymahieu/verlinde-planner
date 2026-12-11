"use client";
// Eén rij per installatie, overal hetzelfde: het hele informatievlak opent de fiche,
// de actie ernaast (Inplannen, Wijzigen, Klant aanvullen) is een aparte knop. Eén klik doet nooit beide.
import Link from "next/link";
import { StatusBadge, TypeMark } from "@/components/badges";
import { ActionList, DueText, PlanAction, customerLine } from "@/components/maintenance-bits";
import { installationName } from "@/lib/data";
import { formatDate, intervalLabel } from "@/lib/maintenance";
import type { Row } from "@/lib/use-assessments";
import { cn } from "@/lib/utils";

/** Kolommen van de volledige lijst (vanaf tablet). Kop en rijen delen ze. */
export const LIST_COLS = "md:grid md:grid-cols-[minmax(0,1fr)_132px_120px_minmax(0,210px)] md:items-start md:gap-x-4";

export function InstallationRow({
  r,
  variant = "compact",
  className,
}: {
  r: Row;
  /** compact: overzicht en klantfiche. full: de onderhoudslijst met status en laatste onderhoud. */
  variant?: "compact" | "full";
  className?: string;
}) {
  const c = customerLine(r);
  const href = `/installaties/${r.inst.id}`;

  const who = (
    <div className="min-w-0">
      <div className="flex min-w-0 items-start gap-2">
        <TypeMark type={r.inst.type} iconOnly className="mt-[3px] shrink-0" />
        {/* Naam en gemeente lopen als tekst door: een lange naam breekt af naar een tweede regel in plaats van afgekapt te worden. */}
        <span className="min-w-0 break-words">
          <span data-name className="text-[14px] font-semibold text-foreground sm:text-[15px]">{c.name ?? <span className="text-muted-foreground">Geen klant gekoppeld</span>}</span>
          {c.city && <span className="ml-2 text-[13px] whitespace-nowrap text-muted-foreground">{c.city}</span>}
        </span>
      </div>
      <div className="mt-0.5 line-clamp-2 pl-[22px] text-[13px] text-foreground-2">
        {installationName(r.inst)}
        <span className="text-muted-foreground"> · {intervalLabel(r.a.interval.months)}</span>
      </div>
      <ActionList actions={variant === "full" ? r.a.actions : r.a.actions.filter((x) => x.kind === "werkbon-bekijken")} className="mt-1 pl-[22px]" max={variant === "full" ? 3 : 1} />
    </div>
  );

  return (
    <li className={cn("group/row flex flex-col sm:flex-row sm:items-stretch", className)} data-row={r.inst.id}>
      <Link
        href={href}
        data-row-link
        className={cn(
          "flex min-w-0 flex-1 gap-4 px-4 py-3 transition-colors duration-100 hover:bg-hover focus-visible:bg-hover focus-visible:outline-offset-[-2px]",
          variant === "full" ? "flex-col md:block" : "flex-col sm:flex-row sm:items-center",
        )}
      >
        {variant === "full" ? (
          <div className={LIST_COLS}>
            {who}
            <div className="mt-2 flex items-center gap-2 pl-[22px] md:mt-0 md:block md:pl-0">
              <StatusBadge toestand={r.a.toestand} />
            </div>
            <div className="hidden text-[13px] tabular-nums md:block">
              {r.a.lastDone ? formatDate(r.a.lastDone.date) : <span className="text-muted-foreground">nog niet geregistreerd</span>}
            </div>
            <div className="mt-1.5 pl-[22px] text-[13px] md:mt-0 md:pl-0">
              <DueText a={r.a} />
            </div>
          </div>
        ) : (
          <>
            <div className="min-w-0 flex-1">{who}</div>
            <div className="pl-[22px] text-sm sm:w-40 sm:shrink-0 sm:pl-0 sm:text-right">
              <DueText a={r.a} compact />
            </div>
          </>
        )}
      </Link>
      {/* Aparte actiecel: op gsm een volle knop onder de rij, vanaf tablet vult de actie de hele cel rechts */}
      <div className="flex px-4 pb-3 sm:w-[140px] sm:shrink-0 sm:border-l sm:p-0">
        <PlanAction r={r} fill />
      </div>
    </li>
  );
}
