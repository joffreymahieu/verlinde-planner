"use client";
// Kleine bouwstenen die op het overzicht, de lijst en de fiche hetzelfde ogen.
import { CalendarCheck, CalendarPlus, FileText, History, PencilLine, Repeat, UserRoundX, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CertaintyMark } from "@/components/badges";
import { useUi } from "@/components/ui-provider";
import { customersById, cityOf, personName } from "@/lib/data";
import { dueSummary, formatDate, type Action, type ActionKind, type Assessment } from "@/lib/maintenance";
import { dayLabel } from "@/lib/format";
import type { Row } from "@/lib/use-assessments";
import { cn } from "@/lib/utils";

export const ACTION_ICON: Record<ActionKind, typeof FileText> = {
  "klant-aanvullen": UserRoundX,
  "werkbon-bekijken": FileText,
  "historiek-controleren": History,
  "interval-aanvullen": Repeat,
  "contract-navragen": ScrollText,
};

export function customerLine(r: Row): { name: string | null; city: string | null } {
  const c = r.inst.customerId ? customersById.get(r.inst.customerId) : undefined;
  return { name: c?.name ?? null, city: cityOf(r.inst) };
}

/** Acties als korte, rustige labels. De uitleg staat in de tooltip en op de fiche. */
export function ActionList({ actions, className, max = 3 }: { actions: Action[]; className?: string; max?: number }) {
  if (!actions.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-x-3 gap-y-1", className)}>
      {actions.slice(0, max).map((a) => {
        const Icon = ACTION_ICON[a.kind];
        return (
          <li key={a.kind} title={a.detail} className={cn("inline-flex items-center gap-1 text-xs", a.blocking ? "font-medium text-foreground" : "text-muted-foreground")}>
            <Icon className="size-3.5" aria-hidden />
            {a.label}
          </li>
        );
      })}
    </ul>
  );
}

/** Vervaldatum met korte uitleg, en een gepland bezoek als dat er is. */
export function DueText({ a, compact }: { a: Assessment; compact?: boolean }) {
  const tone = a.toestand === "te-laat" ? "text-overdue" : "text-muted-foreground";
  return (
    <div className="space-y-0.5">
      {!compact && (
        <div className="tabular-nums">
          {a.dueBasis === "historiek-start" && a.dueDate ? <span className="text-muted-foreground">uiterlijk </span> : null}
          {formatDate(a.dueDate)}
        </div>
      )}
      <div className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs", tone, compact && "sm:justify-end")}>
        <span className="whitespace-nowrap">{dueSummary(a)}</span>
        <CertaintyMark a={a} />
      </div>
      {a.upcoming && (
        <div className="flex items-center gap-1 text-xs text-planned">
          <CalendarCheck className="size-3.5" aria-hidden />
          Ingepland {dayLabel(a.upcoming.date).toLowerCase()}, {a.upcoming.from}, {personName(a.upcoming.resource, true)}
        </div>
      )}
    </div>
  );
}

/**
 * De juiste actie per rij: inplannen of wijzigen. Waar niets te doen valt (geen klant, al ingepland
 * via een bestaande werkbon), staat er gewone tekst zonder knopstijl.
 * fill: op tablet en groter vult de actie haar hele cel, zonder knop in een lege ruimte.
 */
export function PlanAction({ r, size = "sm", label, fill }: { r: Row; size?: "sm" | "default"; label?: string; fill?: boolean }) {
  const { openPlan, editVisit } = useUi();
  const cell = fill
    ? "w-full sm:h-auto sm:min-h-14 sm:self-stretch sm:rounded-none sm:border-0 sm:bg-transparent sm:shadow-none sm:font-medium sm:text-primary sm:hover:bg-selected sm:hover:text-primary focus-visible:-outline-offset-2"
    : "";
  const quiet = cn("inline-flex items-center gap-1.5 text-sm", fill && "w-full justify-center py-2 sm:self-stretch sm:py-0");
  if (!r.a.canPlan) {
    return (
      <span className={cn(quiet, "text-muted-foreground")}>
        <UserRoundX className="size-4" aria-hidden /> Geen klant gekoppeld
      </span>
    );
  }
  if (r.a.upcoming?.source === "app") {
    return (
      <Button size={size} variant={fill ? "outline" : "ghost"} className={cell} onClick={() => editVisit(r.a.upcoming!.ref)}>
        <PencilLine /> Wijzigen
      </Button>
    );
  }
  if (r.a.upcoming?.source === "builddesk") {
    return (
      <span className={cn(quiet, "text-planned")}>
        <CalendarCheck className="size-4" aria-hidden /> Ingepland
      </span>
    );
  }
  return (
    <Button size={size} variant={size === "sm" ? "outline" : "default"} className={cell} onClick={() => openPlan(r.inst.id)}>
      <CalendarPlus /> {label ?? "Inplannen"}
    </Button>
  );
}
