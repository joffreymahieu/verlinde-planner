"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Info, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TypeMark } from "@/components/badges";
import { useUi } from "@/components/ui-provider";
import { Loading, Page, PageHeader } from "@/components/app-shell";
import { customersById, data, fieldResources, installationsById, personName, siteOf } from "@/lib/data";
import { addDays, allBusySlots, findConflicts, mondayOf, slotKey, toMinutes } from "@/lib/scheduling";
import { formatDate } from "@/lib/maintenance";
import { dayLabel, longDate, plural } from "@/lib/format";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Entry {
  key: string;
  ref: string;
  date: string;
  resource: string;
  from: string;
  to: string;
  source: "app" | "builddesk";
  title: string;
  customer: string;
  address: string;
  installationIds: string[];
  accessNote: string | null;
  restricted: boolean;
  invalidTime: boolean;
  conflictWith: string[];
}

function csvEscape(v: string): string {
  return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** De week als eenvoudige lijst (CSV), om door te sturen of af te drukken. */
function downloadWeek(entries: Entry[], week: string) {
  const header = ["datum", "van", "tot", "wie", "klant", "adres", "wat"];
  const lines = [header.join(";")];
  for (const e of [...entries].sort((a, b) => (a.date + a.from + a.resource).localeCompare(b.date + b.from + b.resource))) {
    lines.push([formatDate(e.date), e.from, e.to, personName(e.resource), e.customer, e.address, e.title].map(csvEscape).join(";"));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `planning-week-${week}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function WeekPlanning() {
  const { ready, today, visits, resetVisits } = useStore();
  const { editVisit, toast } = useUi();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [confirmReset, setConfirmReset] = React.useState(false);

  const entries = React.useMemo<Entry[]>(() => {
    const conflicts = findConflicts(allBusySlots(data, visits));
    const out: Entry[] = [];
    const clash = (ref: string, date: string, from: string) =>
      (conflicts.get(slotKey({ ref, date, from })) ?? []).map((b) => `${b.from}–${b.to} ${b.label}`);
    for (const wo of data.workOrders) {
      for (const s of wo.planned) {
        if (!s.date) continue;
        const c = wo.customerId ? customersById.get(wo.customerId) : undefined;
        out.push({
          key: wo.id + s.date + s.from, ref: wo.id,
          date: s.date, resource: s.resource, from: s.from, to: s.to, source: "builddesk",
          title: `${wo.description} (${wo.id})`,
          customer: c?.name ?? "Onbekende klant",
          address: wo.site ?? "",
          installationIds: wo.installationId ? [wo.installationId] : [],
          accessNote: c?.accessNote ?? null,
          restricted: c?.restrictedInfoInBuildDesk ?? false,
          invalidTime: (toMinutes(s.to) ?? 0) <= (toMinutes(s.from) ?? 0),
          conflictWith: clash(wo.id, s.date, s.from),
        });
      }
    }
    for (const v of visits) {
      const inst = installationsById.get(v.installationIds[0]);
      const c = inst?.customerId ? customersById.get(inst.customerId) : undefined;
      out.push({
        key: v.id, ref: v.id,
        date: v.date, resource: v.resource, from: v.from, to: v.to, source: "app",
        title: v.installationIds.map((id) => installationsById.get(id)?.description ?? id).join(" + "),
        customer: c?.name ?? "Geen klant gekoppeld",
        address: (inst && siteOf(inst)) ?? "",
        installationIds: v.installationIds,
        accessNote: c?.accessNote ?? null,
        restricted: c?.restrictedInfoInBuildDesk ?? false,
        invalidTime: false,
        conflictWith: clash(v.id, v.date, v.from),
      });
    }
    return out.sort((a, b) => a.from.localeCompare(b.from));
  }, [visits]);

  if (!ready) return <Loading />;

  const week = mondayOf(params.get("week") ?? today);
  const days = [0, 1, 2, 3, 4].map((i) => addDays(week, i));
  const dayParam = params.get("dag");
  const selectedDay = dayParam && days.includes(dayParam) ? dayParam : days.includes(today) ? today : days[0];
  const go = (w: string, dag?: string) => router.replace(`${pathname}?week=${w}${dag ? `&dag=${dag}` : ""}`, { scroll: false });
  const weekEntries = entries.filter((e) => days.includes(e.date));
  const weekConflicts = weekEntries.filter((e) => e.conflictWith.length > 0).length;
  // Lege week: bied de dichtstbijzijnde week met afspraken aan, zodat ook oudere afspraken te bekijken zijn.
  const otherDates = entries.map((e) => e.date).filter((d) => !days.includes(d));
  const nextWith = otherDates.filter((d) => d > days[4]).sort()[0];
  const prevWith = otherDates.filter((d) => d < days[0]).sort().pop();

  return (
    <Page>
      <PageHeader
        title="Planning"
        description="Wie gaat wanneer waar naartoe. Klik op een bezoek om het aan te passen."
        actions={
          weekEntries.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                downloadWeek(weekEntries, week);
                toast({ title: "Week gedownload", body: `planning-week-${week}.csv, om door te sturen of af te drukken.` });
              }}
            >
              <Download /> Week downloaden
            </Button>
          )
        }
      />

      {/* Weeknavigatie */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border bg-card shadow-soft">
          <Button variant="ghost" size="icon" onClick={() => go(addDays(week, -7))} aria-label="Vorige week" className="rounded-r-none">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" onClick={() => go(mondayOf(today))} className="rounded-none border-x px-3">
            Deze week
          </Button>
          <Button variant="ghost" size="icon" onClick={() => go(addDays(week, 7))} aria-label="Volgende week" className="rounded-l-none">
            <ChevronRight />
          </Button>
        </div>
        <span className="text-sm font-medium">
          {dayLabel(days[0])} tot {dayLabel(days[4])}
        </span>
        <span className="text-[13px] text-muted-foreground">{plural(weekEntries.length, "afspraak", "afspraken")}</span>
        {weekConflicts > 0 && (
          <span className="inline-flex items-center gap-1 rounded-sm bg-danger-soft px-1.5 py-0.5 text-xs font-medium text-danger">
            <AlertTriangle className="size-3.5" aria-hidden /> {plural(weekConflicts, "afspraak overlapt", "afspraken overlappen")}
          </span>
        )}
        {weekEntries.length === 0 && (nextWith || prevWith) && (
          <span className="text-[13px] text-muted-foreground">
            Geen afspraken deze week.{" "}
            {nextWith ? (
              <button type="button" className="text-primary hover:underline" onClick={() => go(mondayOf(nextWith), nextWith)}>
                Volgende afspraak: {dayLabel(nextWith)}
              </button>
            ) : (
              <button type="button" className="text-primary hover:underline" onClick={() => go(mondayOf(prevWith!), prevWith)}>
                Laatste afspraak: {dayLabel(prevWith!)} {prevWith!.slice(0, 4)}
              </button>
            )}
          </span>
        )}
        <div className="ml-auto hidden items-center gap-4 text-xs text-muted-foreground md:flex">
          <Legend className="border-l-primary bg-selected">Bezoek</Legend>
          <Legend className="border-l-border-strong bg-muted">Werkbon met tijdslot</Legend>
          <Legend className="border-l-danger bg-danger-soft">Overlap</Legend>
        </div>
      </div>

      {/* Desktop: technieker × dag, compacte regels zodat ook een volle week scanbaar blijft */}
      <div className="hidden overflow-hidden rounded-lg border bg-card shadow-soft md:block">
        <div className="grid grid-cols-[128px_repeat(5,minmax(0,1fr))] border-b bg-subtle text-xs text-muted-foreground">
          <div className="px-4 py-2" />
          {days.map((d) => {
            const n = entries.filter((e) => e.date === d).length;
            return (
              <div key={d} className={cn("flex items-baseline justify-between border-l px-3 py-2", d === today && "font-medium text-primary")}>
                <span>{d === today ? `Vandaag, ${dayLabel(d)}` : dayLabel(d)}</span>
                {n > 0 && <span className="tabular-nums text-muted-foreground">{n}</span>}
              </div>
            );
          })}
        </div>
        {fieldResources.map((r) => (
          <div key={r.id} className="grid grid-cols-[128px_repeat(5,minmax(0,1fr))] border-b last:border-b-0">
            <div className="flex items-start gap-2 px-4 py-2.5" title={r.name}>
              <span className="truncate text-sm font-semibold">{personName(r.id, true)}</span>
            </div>
            {days.map((d) => {
              const list = entries.filter((e) => e.resource === r.id && e.date === d);
              return (
                <div key={d} className={cn("min-h-11 space-y-1 border-l p-1", d === today && "bg-selected/40")}>
                  {list.map((e) => (
                    <EntryCard key={e.key} e={e} onEdit={e.source === "app" ? () => editVisit(e.ref) : undefined} compact />
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Gsm: dagagenda */}
      <div className="md:hidden">
        <div className="mb-3 grid grid-cols-5 gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Dag">
          {days.map((d) => {
            const n = entries.filter((e) => e.date === d).length;
            const on = d === selectedDay;
            return (
              <button
                key={d}
                role="tab"
                aria-selected={on}
                type="button"
                onClick={() => go(week, d)}
                className={cn("rounded-lg py-1.5 text-center", on ? "bg-card shadow-soft" : "text-muted-foreground")}
              >
                <div className="text-[11px]">{dayLabel(d).split(" ")[0]}</div>
                <div className={cn("text-[15px] font-semibold tabular-nums", d === today && "text-primary")}>{dayLabel(d).split(" ")[1]}</div>
                <div className="text-[10px] text-muted-foreground">{n || "–"}</div>
              </button>
            );
          })}
        </div>
        <h2 className="mb-2 text-sm font-medium">{longDate(selectedDay)}</h2>
        {entries.filter((e) => e.date === selectedDay).length === 0 ? (
          <div className="rounded-lg border border-dashed bg-card/60 p-6 text-center text-sm text-muted-foreground">Geen afspraken op deze dag.</div>
        ) : (
          <ol className="space-y-2">
            {entries
              .filter((e) => e.date === selectedDay)
              .map((e) => (
                <li key={e.key} className="grid grid-cols-[52px_1fr] gap-2">
                  <div className="pt-3 text-right text-sm tabular-nums text-muted-foreground">{e.from}</div>
                  <EntryCard e={e} onEdit={e.source === "app" ? () => editVisit(e.ref) : undefined} showResource />
                </li>
              ))}
          </ol>
        )}
      </div>

      {/* Eerlijk over het prototype: geen gedeelde opslag. Geen melding in de flow, wel hier te vinden. */}
      <p className="mt-8 text-[13px] text-muted-foreground">
        Prototype: nieuwe bezoeken worden bewaard in deze browser, op dit toestel.{" "}
        {confirmReset ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            {plural(visits.length, "bezoek", "bezoeken")} op dit toestel wissen?
            <Button size="sm" variant="destructive" onClick={() => { resetVisits(); setConfirmReset(false); }}>
              Wissen
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>
              Niet wissen
            </Button>
          </span>
        ) : (
          visits.length > 0 && (
            <button type="button" className="underline-offset-2 hover:text-overdue hover:underline" onClick={() => setConfirmReset(true)}>
              Bezoeken op dit toestel wissen
            </button>
          )
        )}
      </p>
    </Page>
  );
}

function Legend({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-3 w-4 rounded-[2px] border-l-[3px]", className)} aria-hidden />
      {children}
    </span>
  );
}

function EntryCard({ e, onEdit, compact, showResource }: { e: Entry; onEdit?: () => void; compact?: boolean; showResource?: boolean }) {
  const conflict = e.conflictWith.length > 0;
  const tooltip = [
    `${e.from}–${e.to} ${e.customer}`,
    e.address,
    e.title,
    e.accessNote ? `Let op: ${e.accessNote}` : "",
    e.restricted ? "Toegangscodes nodig" : "",
    conflict ? `Overlapt met ${e.conflictWith.join("; ")}` : "",
    e.invalidTime ? "Einduur ligt voor het beginuur" : "",
  ]
    .filter(Boolean)
    .join("\n");
  const icons = (
    <>
      {e.installationIds.map((id) => {
        const inst = installationsById.get(id);
        return inst ? <TypeMark key={id} type={inst.type} iconOnly /> : null;
      })}
      {e.restricted && <KeyRound className="size-3 shrink-0 text-muted-foreground" aria-label="Toegangscodes nodig" />}
    </>
  );
  const cls = cn(
    "block w-full rounded-md border-l-[3px] text-left transition-colors",
    e.source === "app" ? "border-l-primary bg-selected hover:bg-selected-strong" : "border-l-border-strong bg-muted hover:bg-muted",
    conflict && "border-l-overdue bg-danger-soft hover:bg-danger-soft",
    compact ? "px-2 py-1" : "p-3",
  );
  const body = compact ? (
    <span className="flex min-w-0 items-center gap-1.5 text-xs">
      <span className="shrink-0 tabular-nums text-muted-foreground">{e.from}</span>
      <span className="min-w-0 flex-1 truncate font-medium">{e.customer}</span>
      {conflict && <AlertTriangle className="size-3 shrink-0 text-overdue" aria-label="Overlapt" />}
      {e.invalidTime && <AlertTriangle className="size-3 shrink-0 text-muted-foreground" aria-label="Ongeldig uur" />}
      <span className="flex shrink-0 items-center gap-1">{icons}</span>
    </span>
  ) : (
    <>
      <div className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
        <span>tot {e.to}</span>
        {showResource && <span>· {personName(e.resource, true)}</span>}
      </div>
      <div className="truncate text-sm font-medium">{e.customer}</div>
      {e.address && <div className="truncate text-xs text-muted-foreground">{e.address}</div>}
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {icons}
        {e.installationIds.length === 0 && <span className="truncate text-xs text-muted-foreground">{e.title}</span>}
      </div>
      {e.accessNote && (
        <div className="mt-1 flex items-start gap-1 text-xs text-foreground-2">
          <Info className="mt-0.5 size-3 shrink-0" aria-hidden /> {e.accessNote}
        </div>
      )}
      {e.invalidTime && <div className="mt-1 text-xs text-muted-foreground">Einduur ligt voor het beginuur</div>}
      {conflict && (
        <div className="mt-1 flex items-start gap-1 text-xs text-overdue">
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span className="line-clamp-2">Overlapt met {e.conflictWith.length === 1 ? e.conflictWith[0] : `${e.conflictWith.length} afspraken`}</span>
        </div>
      )}
    </>
  );
  if (onEdit) {
    return (
      <button type="button" className={cls} onClick={onEdit} title={`${tooltip}\nKlik om te wijzigen`} data-conflict={conflict || undefined} data-visit={e.ref}>
        {body}
      </button>
    );
  }
  const href = e.installationIds[0] ? `/installaties/${e.installationIds[0]}` : null;
  return href ? (
    <Link href={href} className={cls} title={tooltip} data-conflict={conflict || undefined}>
      {body}
    </Link>
  ) : (
    <div className={cls} title={tooltip} data-conflict={conflict || undefined}>
      {body}
    </div>
  );
}
